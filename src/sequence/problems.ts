import { Vector3 } from "three";
import type { AssetRecord } from "../assets/types";
import type { ObjectId, SceneData, SceneObject } from "../scene/types";
import { canPlay } from "./compatibility";
import { activeTracks, clipEnd } from "./evaluate";
import { contentEnd } from "./operations";
import { filmFrames, formatLength, toSeconds } from "./time";
import type { Clip, MotionClip, Track, TrackKind } from "./types";

/* Finds clips that cannot work, and explains the reason to the user. */

type FindAsset = (id: string) => AssetRecord | undefined;

/** If a kind of track makes sense for an object. */
export function canHaveTrack(object: SceneObject | undefined, kind: TrackKind) {
  if (kind === "environment" || kind === "event") return true;
  if (!object) return false;
  if (kind === "animation") return object.asset?.source === "library";
  if (kind === "light") return object.light !== null;
  return true;
}

export function trackProblem(
  { objects }: SceneData,
  { kind, objectId }: Track,
): string | null {
  if (kind === "environment" || kind === "event") return null;
  if (!objectId || !objects[objectId]) return "This track has no object.";
  if (canHaveTrack(objects[objectId], kind)) return null;
  return kind === "light"
    ? "The object of this track is not a light."
    : "The object of this track has no animations.";
}

export function clipProblem(
  scene: SceneData,
  track: Track,
  clip: Clip,
  findAsset: FindAsset,
): string | null {
  const problem = trackProblem(scene, track);
  if (problem) return problem;
  if (clip.kind === "animation") {
    const source = findAsset(clip.source.assetId);
    if (source?.type !== "model") {
      return "The model with this animation is missing.";
    }
    if (!source.model.clips.some(({ name }) => name === clip.source.clip)) {
      return `${source.name} has no animation called ${clip.source.clip}.`;
    }
    const own = scene.objects[track.objectId ?? ""]?.asset;
    const target = own && findAsset(own.id);
    if (target?.type === "model" && !canPlay(source, target)) {
      return `The bones of ${source.name} do not fit ${target.name}.`;
    }
  }
  if (clip.kind === "environment" && clip.property === "fogDensity") {
    if (scene.environment.fog.mode !== "exponential") {
      return "This only shows with exponential fog. Change the fog in the World tab.";
    }
  }
  return null;
}

/* Movement */

/** The distance in the space of the parent. */
export function motionDistance({ from, to }: MotionClip) {
  return new Vector3(...from.position).distanceTo(new Vector3(...to.position));
}

export function motionSpeed(clip: MotionClip, fps: number) {
  return motionDistance(clip) / toSeconds(clip.length, fps);
}

/**
 * Explains why feet can slide. The studio does not lock feet to the ground, so
 * the speeds of the animation and of the movement have to match by hand.
 */
export function motionHints(
  scene: SceneData,
  track: Track,
  clip: MotionClip,
): string[] {
  const object = scene.objects[track.objectId ?? ""];
  if (object?.asset?.source !== "library") return [];
  const distance = motionDistance(clip);
  if (distance < 0.05) return [];

  const hints: string[] = [];
  const playing = activeTracks(scene.sequence)
    .filter(({ kind, objectId }) => kind === "animation" && objectId === object.id)
    .flatMap((item) => item.clips)
    .filter(
      (item) =>
        item.enabled && item.start < clipEnd(clip) && clipEnd(item) > clip.start,
    );
  if (playing.length === 0) {
    hints.push(
      "No animation clip plays during this movement, so the model glides. Add a walk clip for the same time.",
    );
  } else {
    hints.push(
      `The feet slide when the speed of the animation does not match ${motionSpeed(clip, scene.sequence.fps).toFixed(2)} m/s. Change the speed of the animation clip, or the length of this one.`,
    );
    if (clip.easing !== "linear") {
      hints.push(
        "The movement speeds up or slows down, but the steps do not. Linear fits a walk best.",
      );
    }
  }
  return hints;
}

/* The whole timeline */

/** From here, playback gets slow on many computers. */
export const heavyLimits = { characters: 12, clips: 2000 };

export function sequenceHints(scene: SceneData): string[] {
  const { sequence } = scene;
  const hints: string[] = [];
  const length = filmFrames(scene);
  const end = contentEnd(sequence);
  if (end > length) {
    hints.push(
      `Clips go on for ${formatLength(end - length, sequence.fps)} after the end of the film. This part does not play.`,
    );
  }
  const animated = new Set<ObjectId>(
    activeTracks(sequence)
      .filter(({ kind, clips }) => kind === "animation" && clips.length > 0)
      .flatMap(({ objectId }) => objectId ?? []),
  );
  if (animated.size > heavyLimits.characters) {
    hints.push(
      `${animated.size} characters are animated. Playback can become slow. Exported images stay the same.`,
    );
  }
  const clips = sequence.tracks.reduce((sum, track) => sum + track.clips.length, 0);
  if (clips > heavyLimits.clips) {
    hints.push(`The timeline has ${clips} clips, so editing can become slow.`);
  }
  const hasSolo = sequence.tracks.some(({ solo }) => solo);
  if (hasSolo) {
    hints.push("Solo is on, so all other tracks have no effect, also in images.");
  }
  return hints;
}
