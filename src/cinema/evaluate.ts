import { Matrix4, Quaternion, Vector3 } from "three";
import { worldMatrix } from "../scene/matrices";
import type { ObjectId, SceneData, Vector } from "../scene/types";
import { shotIndexAt, shotStart } from "../timeline/timeline";
import { blurStrength, halfHeight, ratioOf } from "./lens";
import type {
  CameraData,
  CameraMove,
  Easing,
  Projection,
  Shot,
  Viewpoint,
} from "./types";

/*
 * Calculates cameras from the scene data and a time. Nothing here remembers the
 * last frame, so the same time always gives the same picture, in any order.
 */

/** A camera at one moment. */
export type CameraPose = {
  position: Vector3;
  quaternion: Quaternion;
  projection: Projection;
  /** Half of the picture height at a distance of one meter. */
  halfHeight: number;
  /** The visible height in meters, for orthographic cameras. */
  orthoHeight: number;
  near: number;
  far: number;
  /** Null fills the space that is there. */
  aspect: number | null;
  /** The point that the camera looks at or turns around. */
  pivot: Vector3;
  focus: number;
  /** Null uses the depth of field of the project. */
  blur: { strength: number; max: number } | null;
};

const UP = new Vector3(0, 1, 0);

export function ease(easing: Easing, value: number) {
  const time = Math.min(1, Math.max(0, value));
  if (easing === "in") return time * time;
  if (easing === "out") return 1 - (1 - time) ** 2;
  if (easing === "inOut") {
    return time < 0.5 ? 2 * time * time : 1 - 2 * (1 - time) ** 2;
  }
  return time;
}

/** The rotation of a camera that looks from one point to another. */
export function lookRotation(from: Vector3, to: Vector3) {
  const flat = Math.hypot(to.x - from.x, to.z - from.z);
  // Straight down has no clear "up". The top of the picture is then -Z.
  const up = flat < 1e-5 ? new Vector3(0, 0, -1) : UP;
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().lookAt(from, to, up),
  );
}

function objectPoint(
  scene: SceneData,
  id: ObjectId,
  offset: Vector,
  time: number,
) {
  if (!scene.objects[id]) return null;
  return new Vector3(...offset).applyMatrix4(worldMatrix(scene, id, time));
}

const SMOOTH_STEPS = 12;

/**
 * Where an object was during the last moments, with more weight on now. This is
 * a function of the time, unlike a spring, which depends on the frame rate.
 */
function smoothPoint(
  scene: SceneData,
  id: ObjectId,
  offset: Vector,
  time: number,
  smoothing: number,
) {
  if (smoothing <= 0) return objectPoint(scene, id, offset, time);
  const sum = new Vector3();
  let total = 0;
  for (let step = 0; step < SMOOTH_STEPS; step += 1) {
    const age = (step / SMOOTH_STEPS) * smoothing;
    const point = objectPoint(scene, id, offset, Math.max(0, time - age));
    if (!point) return null;
    const weight = 1 - step / SMOOTH_STEPS;
    sum.addScaledVector(point, weight);
    total += weight;
  }
  return sum.divideScalar(total);
}

/** The point that a camera looks at, or null without a target. */
export function targetPoint(
  scene: SceneData,
  { target, smoothing }: CameraData,
  time: number,
): Vector3 | null {
  if (target.type === "point") return new Vector3(...target.point);
  if (target.type === "none") return null;
  return smoothPoint(scene, target.objectId, target.offset, time, smoothing);
}

/**
 * The time of the movement of a camera. It counts from the start of the last
 * shot with this camera, so moving a shot also moves its camera movement.
 */
export function cameraClock({ film }: SceneData, id: ObjectId, time: number) {
  let start = 0;
  let clock: number | null = null;
  let isUsed = false;
  for (const { cameraId, duration } of film.shots) {
    if (cameraId === id) {
      isUsed = true;
      if (start <= time) clock = time - start;
    }
    start += duration;
  }
  // Before its first shot, a camera waits at its start.
  return clock ?? (isUsed ? 0 : time);
}

export function moveProgress(move: CameraMove, clock: number) {
  if (move.type === "static") return 0;
  return ease(move.easing, (clock - move.start) / move.duration);
}

/** How far a target object moved since the start of the film. */
function targetTravel(scene: SceneData, data: CameraData, time: number) {
  if (data.target.type !== "object") return new Vector3();
  const now = targetPoint(scene, data, time);
  const { objectId, offset } = data.target;
  const start = objectPoint(scene, objectId, offset, 0);
  return now && start ? now.sub(start) : new Vector3();
}

/** Moves the camera. The rotation is the view before the movement. */
function moveOffset(
  scene: SceneData,
  data: CameraData,
  time: number,
  clock: number,
  position: Vector3,
  rotation: Quaternion,
  pivot: Vector3,
): Vector3 {
  const { move } = data;
  const progress = moveProgress(move, clock);
  const distance = move.distance * progress;
  const along = (x: number, y: number, z: number) =>
    new Vector3(x, y, z).applyQuaternion(rotation).multiplyScalar(distance);

  switch (move.type) {
    case "dollyIn":
      return along(0, 0, -1);
    case "dollyOut":
      return along(0, 0, 1);
    case "truckLeft":
      return along(-1, 0, 0);
    case "truckRight":
      return along(1, 0, 0);
    case "pedestalUp":
      return new Vector3(0, distance, 0);
    case "pedestalDown":
      return new Vector3(0, -distance, 0);
    case "crane": {
      const forward = along(0, 0, -1).setY(0).multiplyScalar(0.4);
      return forward.setY(distance);
    }
    case "orbit": {
      const arm = position.clone().sub(pivot);
      return arm
        .clone()
        .applyAxisAngle(UP, move.angle * progress)
        .sub(arm);
    }
    case "tracking": {
      const side = along(1, 0, 0);
      // A camera that follows its target already moves along.
      if (data.follow) return side;
      const start = Math.max(0, time - Math.max(0, clock - move.start));
      const end = Math.min(time, start + move.duration);
      return side
        .add(targetTravel(scene, data, end))
        .sub(targetTravel(scene, data, start));
    }
    default:
      return new Vector3();
  }
}

/** These movements keep the subject in the picture. */
const keepsAim = new Set(["orbit", "tracking", "crane"]);

/** Where a cinematic camera is and what it sees. */
export function cameraPose(
  scene: SceneData,
  id: ObjectId | null,
  time: number,
): CameraPose | null {
  const data = id ? scene.objects[id]?.camera : null;
  if (!id || !data) return null;

  const position = new Vector3();
  let quaternion = new Quaternion();
  worldMatrix(scene, id, time).decompose(position, quaternion, new Vector3());
  if (data.follow) position.add(targetTravel(scene, data, time));

  const aim = targetPoint(scene, data, time);
  const canAim = aim !== null && aim.distanceTo(position) > 1e-4;
  if (canAim) quaternion = lookRotation(position, aim);
  const pivot =
    aim ??
    new Vector3(0, 0, -data.focusDistance)
      .applyQuaternion(quaternion)
      .add(position);

  const clock = cameraClock(scene, id, time);
  position.add(
    moveOffset(scene, data, time, clock, position, quaternion, pivot),
  );
  if (canAim || keepsAim.has(data.move.type)) {
    if (pivot.distanceTo(position) > 1e-4) {
      quaternion = lookRotation(position, pivot);
    }
  }
  const { move } = data;
  const turn = move.angle * moveProgress(move, clock);
  if (move.type === "pan") {
    // A pan turns around the vertical axis, so the horizon stays level.
    quaternion.premultiply(new Quaternion().setFromAxisAngle(UP, turn));
  }
  if (move.type === "tilt") {
    quaternion.multiply(
      new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), turn),
    );
  }
  quaternion.multiply(
    new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), data.roll),
  );

  const focus = focusDistance(scene, data, time, position, quaternion, aim);
  const { depthOfField } = data;
  const isBlurred =
    depthOfField.enabled && data.projection === "perspective";
  return {
    position,
    quaternion,
    projection: data.projection,
    halfHeight: halfHeight(data),
    orthoHeight: data.orthoHeight / data.zoom,
    near: data.near,
    far: Math.max(data.near + 0.01, data.far),
    aspect: ratioOf(data.aspect),
    pivot,
    focus,
    blur: isBlurred
      ? {
          strength: blurStrength(data, depthOfField.fStop, focus),
          max: depthOfField.maxBlur,
        }
      : { strength: 0, max: 0 },
  };
}

/** The distance along the view, because the sharp area is a flat plane. */
function focusDistance(
  scene: SceneData,
  data: CameraData,
  time: number,
  position: Vector3,
  quaternion: Quaternion,
  aim: Vector3 | null,
) {
  const { focus } = data;
  let point: Vector3 | null = null;
  if (focus.mode === "target") point = aim;
  if (focus.mode === "object") {
    point = smoothPoint(
      scene,
      focus.objectId,
      focus.offset,
      time,
      data.smoothing,
    );
  }
  if (!point) return data.focusDistance;
  const forward = new Vector3(0, 0, -1).applyQuaternion(quaternion);
  return Math.max(0.01, point.sub(position).dot(forward));
}

/** The field of view that all shots without a camera have. */
export const VIEWPOINT_FOV = 44;

export function viewpointPose({ position, target }: Viewpoint): CameraPose {
  const from = new Vector3(...position);
  const pivot = new Vector3(...target);
  return {
    position: from,
    quaternion: lookRotation(from, pivot),
    projection: "perspective",
    halfHeight: Math.tan((VIEWPOINT_FOV * Math.PI) / 360),
    orthoHeight: 4,
    near: 0.1,
    far: 1000,
    aspect: null,
    pivot,
    focus: Math.max(0.01, from.distanceTo(pivot)),
    blur: null,
  };
}

function shotPose(scene: SceneData, shot: Shot, time: number): CameraPose {
  return cameraPose(scene, shot.cameraId, time) ?? viewpointPose(shot.viewpoint);
}

/** Two cameras can only blend when they have the same kind of picture. */
export function canBlend(from: CameraPose, to: CameraPose) {
  return from.projection === to.projection;
}

const mix = (from: number, to: number, amount: number) =>
  from + (to - from) * amount;
/** Lengths of a lens change evenly when their ratio does. */
const mixRatio = (from: number, to: number, amount: number) =>
  from * (to / from) ** amount;

export function blendPoses(
  from: CameraPose,
  to: CameraPose,
  amount: number,
): CameraPose {
  const position = from.position.clone().lerp(to.position, amount);
  const pivot = from.pivot.clone().lerp(to.pivot, amount);
  // Shots without a camera always look at their point, so the flight does too.
  const hasNoCamera = from.aspect === null && to.aspect === null;
  return {
    ...to,
    position,
    pivot,
    quaternion:
      hasNoCamera && pivot.distanceTo(position) > 1e-4
        ? lookRotation(position, pivot)
        : from.quaternion.clone().slerp(to.quaternion, amount),
    halfHeight: mixRatio(from.halfHeight, to.halfHeight, amount),
    orthoHeight: mixRatio(from.orthoHeight, to.orthoHeight, amount),
    near: mixRatio(from.near, to.near, amount),
    far: mixRatio(from.far, to.far, amount),
    focus: mixRatio(from.focus, to.focus, amount),
    blur:
      from.blur || to.blur
        ? {
            strength: mix(from.blur?.strength ?? 0, to.blur?.strength ?? 0, amount),
            max: mix(from.blur?.max ?? 0, to.blur?.max ?? 0, amount),
          }
        : null,
  };
}

/** The picture of the finished film at a time, with cuts and flights. */
export function filmPose(scene: SceneData, time: number): CameraPose {
  const { shots } = scene.film;
  const index = shotIndexAt(shots, time);
  const shot = shots[index];
  const pose = shotPose(scene, shot, time);
  const { type, duration } = shot.transition;
  const clock = time - shotStart(shots, index);
  if (type === "cut" || index === 0 || clock >= duration) return pose;

  const last = shotPose(scene, shots[index - 1], time);
  return canBlend(last, pose)
    ? blendPoses(last, pose, ease("inOut", clock / duration))
    : pose;
}
