import { Color, Euler, Quaternion, Vector3 } from "three";
import { ease } from "../cinema/easing";
import type { Easing } from "../cinema/types";
import type { LightSettings } from "../lighting/types";
import type {
  EnvironmentSettings,
  ObjectId,
  SceneData,
  SceneObject,
  Vector,
} from "../scene/types";
import type { RenderSettings } from "../rendering/types";
import { framePosition } from "./time";
import type {
  AnimationClip,
  Clip,
  EnvironmentClip,
  EnvironmentProperty,
  LightClip,
  MotionClip,
  MotionPose,
  SequenceData,
  Track,
  VisibilityClip,
} from "./types";

/*
 * Reads the timeline at a time. Everything is a function of the scene data and
 * the time: nothing here remembers the last frame, so playing, scrubbing in any
 * direction, and exporting always give the same result.
 *
 * Rules for conflicts:
 * - An upper track wins over a lower one, and a clip that starts later wins
 *   over an earlier one on the same track.
 * - Motion, light, and environment values stay where the last clip ended.
 * - Visible, hidden, on, and off only count inside of their clip.
 * - Before its first clip, everything has its own value from the scene.
 */

/** Finished tracks of one kind, from top to bottom, each sorted by start. */
type Lanes<T extends Clip> = T[][];

type ObjectChannels = {
  animation: Lanes<AnimationClip>;
  motion: Lanes<MotionClip>;
  visibility: Lanes<VisibilityClip>;
  enabled: Lanes<LightClip>;
  intensity: Lanes<LightClip>;
  color: Lanes<LightClip>;
};

type Compiled = {
  objects: Map<ObjectId, ObjectChannels>;
  exposure: Lanes<EnvironmentClip>;
  fogDensity: Lanes<EnvironmentClip>;
};

const compiled = new WeakMap<SequenceData, Compiled>();

/** Muted tracks, and tracks next to a solo track, have no effect. */
export function activeTracks({ tracks }: SequenceData): Track[] {
  const hasSolo = tracks.some((track) => track.solo);
  return tracks.filter((track) => !track.muted && (!hasSolo || track.solo));
}

function createChannels(): ObjectChannels {
  return {
    animation: [],
    motion: [],
    visibility: [],
    enabled: [],
    intensity: [],
    color: [],
  };
}

/** Sorts the clips once for each version of the timeline. */
function compile(sequence: SequenceData): Compiled {
  const known = compiled.get(sequence);
  if (known) return known;

  const result: Compiled = { objects: new Map(), exposure: [], fogDensity: [] };
  for (const { kind, objectId, clips } of activeTracks(sequence)) {
    const sorted = clips
      .filter((clip) => clip.enabled)
      .sort((a, b) => a.start - b.start);
    if (sorted.length === 0 || kind === "event") continue;

    if (kind === "environment") {
      for (const property of ["exposure", "fogDensity"] as const) {
        const lane = (sorted as EnvironmentClip[]).filter(
          (clip) => clip.property === property,
        );
        if (lane.length > 0) result[property].push(lane);
      }
      continue;
    }
    if (!objectId) continue;
    const channels = result.objects.get(objectId) ?? createChannels();
    result.objects.set(objectId, channels);
    if (kind === "light") {
      for (const property of ["enabled", "intensity", "color"] as const) {
        const lane = (sorted as LightClip[]).filter(
          (clip) => clip.property === property,
        );
        if (lane.length > 0) channels[property].push(lane);
      }
    } else (channels[kind] as Clip[][]).push(sorted);
  }
  compiled.set(sequence, result);
  return result;
}

/** The objects that the timeline changes, except by event tracks. */
export function drivenIds({ sequence }: SceneData): Iterable<ObjectId> {
  return compile(sequence).objects.keys();
}

export const clipEnd = ({ start, length }: Pick<Clip, "start" | "length">) =>
  start + length;

const isActive = (clip: Clip, frame: number) =>
  clip.start <= frame && frame < clipEnd(clip);

/** The clip that decides at a frame, without any that already ended. */
function activeClip<T extends Clip>(lanes: Lanes<T>, frame: number) {
  for (const lane of lanes) {
    const clip = lane.findLast((item) => isActive(item, frame));
    if (clip) return clip;
  }
  return null;
}

/** The clip that ended last. */
function lastClip<T extends Clip>(lanes: Lanes<T>, frame: number) {
  let last: T | null = null;
  for (const lane of lanes) {
    for (const clip of lane) {
      const end = clipEnd(clip);
      if (end <= frame && (!last || end > clipEnd(last))) last = clip;
    }
  }
  return last;
}

/** The clip that sets a value that stays after its end. */
const heldClip = <T extends Clip>(lanes: Lanes<T>, frame: number) =>
  activeClip(lanes, frame) ?? lastClip(lanes, frame);

const progressOf = (clip: Clip, frame: number) =>
  Math.min(1, Math.max(0, (frame - clip.start) / clip.length));

/* Motion */

const toQuaternion = (rotation: Vector) =>
  new Quaternion().setFromEuler(new Euler(...rotation));

const UP = new Vector3(0, 1, 0);

/**
 * The rotation that looks along a path. Models look along +Z. Cameras and
 * lights look along -Z, so their front is on the other side.
 */
export function pathRotation(
  from: Vector,
  to: Vector,
  looksBack = false,
): Quaternion | null {
  const [x, z] = [to[0] - from[0], to[2] - from[2]];
  // A path straight up has no direction to look at.
  if (Math.hypot(x, z) < 1e-4) return null;
  const angle = Math.atan2(x, z) + (looksBack ? Math.PI : 0);
  return new Quaternion().setFromAxisAngle(UP, angle);
}

export type EvaluatedMotion = { position: Vector3; quaternion: Quaternion };

/** Where a motion clip puts its object, in the space of the parent. */
export function motionAt(
  clip: MotionClip,
  frame: number,
  looksBack = false,
): EvaluatedMotion {
  const { from, to, easing, facing, turnIn, turnOut, length } = clip;
  const progress = ease(easing, progressOf(clip, frame));
  const position = new Vector3(...from.position).lerp(
    new Vector3(...to.position),
    progress,
  );
  const start = toQuaternion(from.rotation);
  if (facing === "fixed") return { position, quaternion: start };

  const end = toQuaternion(to.rotation);
  const path =
    facing === "path"
      ? pathRotation(from.position, to.position, looksBack)
      : null;
  if (!path) return { position, quaternion: start.slerp(end, progress) };

  const passed = Math.min(length, Math.max(0, frame - clip.start));
  const quaternion = path;
  if (turnIn > 0 && passed < turnIn) {
    quaternion.copy(start.slerp(path, ease("inOut", passed / turnIn)));
  }
  const left = length - passed;
  if (turnOut > 0 && left < turnOut) {
    quaternion.slerp(end, ease("inOut", 1 - left / turnOut));
  }
  return { position, quaternion };
}

const looksBack = ({ camera, light }: SceneObject) => Boolean(camera || light);

/** Null while the object is at its own place from the scene. */
export function objectMotion(
  { sequence, objects }: SceneData,
  id: ObjectId,
  time: number,
): EvaluatedMotion | null {
  const lanes = compile(sequence).objects.get(id)?.motion;
  if (!lanes?.length) return null;
  const frame = framePosition(time, sequence.fps);
  const clip = heldClip(lanes, frame);
  return clip && motionAt(clip, frame, looksBack(objects[id]));
}

/** The same place as plain numbers, for the start or end of a clip. */
export function poseOfObject(
  scene: SceneData,
  id: ObjectId,
  time: number,
): MotionPose {
  const motion = objectMotion(scene, id, time);
  if (!motion) {
    const { position, rotation } = scene.objects[id].transform;
    return { position, rotation };
  }
  return poseFrom(motion);
}

export function poseFrom({ position, quaternion }: EvaluatedMotion): MotionPose {
  const { x, y, z } = new Euler().setFromQuaternion(quaternion);
  return { position: position.toArray(), rotation: [x, y, z] };
}

/* Animation */

/** One animation at one moment, and how much of it the object shows. */
export type PoseLayer = {
  /** Null is the model of the object itself. */
  assetId: string | null;
  clip: string;
  /** Seconds that the clip played, before looping and reversing. */
  elapsed: number;
  loop: boolean;
  reverse: boolean;
  /** All layers of an object together are one. */
  weight: number;
};

/** The time inside the source clip. */
export function sourceTime(
  { elapsed, loop, reverse }: Pick<PoseLayer, "elapsed" | "loop" | "reverse">,
  duration: number,
) {
  if (!(duration > 0)) return 0;
  const time = loop
    ? ((elapsed % duration) + duration) % duration
    : Math.min(duration, Math.max(0, elapsed));
  return reverse ? duration - time : time;
}

/** Seconds inside the source at a frame, which can be outside of the clip. */
export function clipElapsed(clip: AnimationClip, frame: number, fps: number) {
  return clip.offset + ((frame - clip.start) / fps) * clip.speed;
}

function layerOf(
  clip: AnimationClip,
  frame: number,
  fps: number,
  weight: number,
): PoseLayer {
  return {
    assetId: clip.source.assetId,
    clip: clip.source.clip,
    elapsed: clipElapsed(clip, frame, fps),
    loop: clip.loop,
    reverse: clip.reverse,
    weight,
  };
}

/** Two clips cross over when the second starts inside of the first. */
const crossesInto = (first: Clip, second: Clip) =>
  first.start <= second.start &&
  clipEnd(first) > second.start &&
  clipEnd(first) < clipEnd(second);

/** The frames in which a clip appears, from its own value or an overlap. */
export function blendInOf(clip: AnimationClip, lane: AnimationClip[]) {
  const overlap = lane.reduce(
    (longest, other) =>
      other !== clip && other.enabled && crossesInto(other, clip)
        ? Math.max(longest, clipEnd(other) - clip.start)
        : longest,
    0,
  );
  return overlap > 0 ? overlap : Math.min(clip.blendIn, clip.length);
}

/** An overlap already hides the end of the earlier clip. */
function blendOutOf(clip: AnimationClip, lane: AnimationClip[]) {
  const isCovered = lane.some(
    (other) => other !== clip && other.enabled && crossesInto(clip, other),
  );
  return isCovered ? 0 : Math.min(clip.blendOut, clip.length);
}

function strengthOf(clip: AnimationClip, lane: AnimationClip[], frame: number) {
  const blendIn = blendInOf(clip, lane);
  const blendOut = blendOutOf(clip, lane);
  const start = blendIn > 0 ? (frame - clip.start) / blendIn : 1;
  const end = blendOut > 0 ? (clipEnd(clip) - frame) / blendOut : 1;
  return ease("inOut", Math.min(start, end));
}

const MIN_WEIGHT = 1e-4;

/**
 * The animations that an object shows at a time, from the strongest track down.
 * Clips lie over each other: each one covers a part of what is below, and the
 * rest shows the clip before it, then lower tracks, and last the animation of
 * the object itself.
 */
export function animationLayers(
  { sequence, objects }: SceneData,
  id: ObjectId,
  time: number,
): PoseLayer[] {
  const own = objects[id]?.animation;
  const base: PoseLayer | null = own
    ? {
        assetId: null,
        clip: own.clip,
        elapsed: time * own.speed,
        loop: own.loop,
        reverse: false,
        weight: 1,
      }
    : null;
  const lanes = compile(sequence).objects.get(id)?.animation;
  if (!lanes?.length) return base ? [base] : [];

  const { fps } = sequence;
  const frame = framePosition(time, fps);
  const layers: PoseLayer[] = [];
  let rest = 1;
  const add = (clip: AnimationClip, strength: number) => {
    const weight = rest * strength;
    rest -= weight;
    if (weight > MIN_WEIGHT) layers.push(layerOf(clip, frame, fps, weight));
  };

  for (const lane of lanes) {
    const active = lane.filter((clip) => isActive(clip, frame)).reverse();
    for (const clip of active) {
      if (rest > MIN_WEIGHT) add(clip, strengthOf(clip, lane, frame));
    }
    const first = active.at(-1);
    if (rest > MIN_WEIGHT && first && frame - first.start < first.blendIn) {
      // The clip right before this one goes on until the mix is over.
      const before = lane.findLast((clip) => clipEnd(clip) === first.start);
      if (before) add(before, 1);
    }
    if (rest <= MIN_WEIGHT) break;
  }

  if (rest > MIN_WEIGHT && base) layers.push({ ...base, weight: rest });
  if (layers.length > 0) {
    const total = layers.reduce((sum, { weight }) => sum + weight, 0);
    return layers.map((layer) => ({ ...layer, weight: layer.weight / total }));
  }
  // Between clips, the last pose stays. Before all clips, the first one waits.
  const last = lastClip(lanes, frame);
  if (last) return [layerOf(last, clipEnd(last), fps, 1)];
  const next = lanes
    .map(([clip]) => clip)
    .sort((a, b) => a.start - b.start)[0];
  return [layerOf(next, next.start, fps, 1)];
}

/* Visibility */

/** If the object itself is visible, without the groups around it. */
export function ownVisibleAt(
  { sequence, objects }: SceneData,
  id: ObjectId,
  time: number,
): boolean {
  const lanes = compile(sequence).objects.get(id)?.visibility;
  const clip =
    lanes?.length && activeClip(lanes, framePosition(time, sequence.fps));
  return clip ? clip.visible : Boolean(objects[id]?.visible);
}

/** If an object shows at a time. A hidden parent also hides it. */
export function visibleAt(scene: SceneData, id: ObjectId, time: number) {
  for (let item: ObjectId | null = id; item; ) {
    if (!ownVisibleAt(scene, item, time)) return false;
    item = scene.objects[item]?.parentId ?? null;
  }
  return true;
}

/* Values */

const mixNumbers = (from: number, to: number, easing: Easing, value: number) =>
  from + (to - from) * ease(easing, value);

/** Mixes the light of two colors, which looks even and never gets muddy. */
export function mixColors(from: string, to: string, amount: number) {
  if (amount <= 0) return from;
  if (amount >= 1) return to;
  return `#${new Color(from).lerp(new Color(to), amount).getHexString()}`;
}

const lastLights = new WeakMap<
  LightSettings,
  { enabled: boolean; intensity: number; color: string; result: LightSettings }
>();

/** The settings of a light at a time. Equal values give the same object. */
export function lightAt(
  { sequence, objects }: SceneData,
  id: ObjectId,
  time: number,
): LightSettings | null {
  const light = objects[id]?.light ?? null;
  const channels = compile(sequence).objects.get(id);
  if (!light || !channels) return light;
  const frame = framePosition(time, sequence.fps);

  let { enabled, intensity, color } = light;
  const isOn = activeClip(channels.enabled, frame);
  if (isOn?.property === "enabled") enabled = isOn.value;
  const strength = heldClip(channels.intensity, frame);
  if (strength?.property === "intensity") {
    intensity = mixNumbers(
      strength.from,
      strength.to,
      strength.easing,
      progressOf(strength, frame),
    );
  }
  const paint = heldClip(channels.color, frame);
  if (paint?.property === "color") {
    color = mixColors(
      paint.from,
      paint.to,
      ease(paint.easing, progressOf(paint, frame)),
    );
  }
  if (
    enabled === light.enabled &&
    intensity === light.intensity &&
    color === light.color
  ) {
    return light;
  }
  const last = lastLights.get(light);
  if (
    last?.enabled === enabled &&
    last.intensity === intensity &&
    last.color === color
  ) {
    return last.result;
  }
  const result = { ...light, enabled, intensity, color };
  lastLights.set(light, { enabled, intensity, color, result });
  return result;
}

/** True when a clip turns this light on or off. */
export function switchesLight({ sequence }: SceneData, id: ObjectId) {
  return Boolean(compile(sequence).objects.get(id)?.enabled.length);
}

/** The value of the world at a time, or null for the one of the scene. */
export function environmentValue(
  { sequence }: SceneData,
  property: EnvironmentProperty,
  time: number,
): number | null {
  const lanes = compile(sequence)[property];
  if (lanes.length === 0) return null;
  const frame = framePosition(time, sequence.fps);
  const clip = heldClip(lanes, frame);
  return (
    clip && mixNumbers(clip.from, clip.to, clip.easing, progressOf(clip, frame))
  );
}

const lastWorlds = new WeakMap<EnvironmentSettings, EnvironmentSettings>();
const lastRenders = new WeakMap<RenderSettings, RenderSettings>();

/**
 * The scene with the exposure and the fog of a time. Equal values give the same
 * objects, so the renderer only updates what changed.
 */
export function sceneAt(scene: SceneData, time: number): SceneData {
  const exposure = environmentValue(scene, "exposure", time);
  const density = environmentValue(scene, "fogDensity", time);
  let { render, environment } = scene;
  if (exposure !== null && exposure !== render.exposure) {
    const last = lastRenders.get(render);
    const next =
      last?.exposure === exposure ? last : { ...render, exposure };
    lastRenders.set(render, next);
    render = next;
  }
  if (density !== null && density !== environment.fog.density) {
    const last = lastWorlds.get(environment);
    const next =
      last?.fog.density === density
        ? last
        : { ...environment, fog: { ...environment.fog, density } };
    lastWorlds.set(environment, next);
    environment = next;
  }
  return render === scene.render && environment === scene.environment
    ? scene
    : { ...scene, render, environment };
}
