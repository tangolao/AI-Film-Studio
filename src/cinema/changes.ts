import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { matrixToTransform, worldMatrix } from "../scene/matrices";
import type { ObjectId, SceneData, Transform, Vector } from "../scene/types";
import { shotStart } from "../timeline/timeline";
import { cameraPose, type CameraPose } from "./evaluate";
import type { CameraData, Viewpoint } from "./types";

/* Pure functions that keep cameras, targets, and shots together. */

export function camerasOf({ objects }: SceneData): ObjectId[] {
  return Object.values(objects)
    .filter((object) => object.camera)
    .map((object) => object.id);
}

/** The objects that a camera looks at or focuses on. */
export function targetIds({ target, focus }: CameraData): ObjectId[] {
  return [
    ...(target.type === "object" ? [target.objectId] : []),
    ...(focus.mode === "object" ? [focus.objectId] : []),
  ];
}

function isInside(
  { objects }: SceneData,
  id: ObjectId | null,
  containerId: ObjectId,
) {
  for (let item = id; item; item = objects[item]?.parentId ?? null) {
    if (item === containerId) return true;
  }
  return false;
}

/**
 * A camera cannot depend on itself. That happens with its own children, and
 * with another camera whose target leads back to it.
 */
export function canTarget(
  scene: SceneData,
  cameraId: ObjectId,
  targetId: ObjectId,
): boolean {
  if (!scene.objects[targetId]) return false;
  const seen = new Set<ObjectId>();
  const queue = [targetId];
  while (queue.length > 0) {
    const id = queue.pop() as ObjectId;
    if (seen.has(id)) continue;
    seen.add(id);
    if (isInside(scene, id, cameraId)) return false;
    // The place of an object depends on all cameras above it.
    for (let item: ObjectId | null = id; item; ) {
      const object: SceneData["objects"][string] | undefined =
        scene.objects[item];
      if (object?.camera) queue.push(...targetIds(object.camera));
      item = object?.parentId ?? null;
    }
  }
  return true;
}

/** The pose of a camera as a viewpoint, for shots that lose their camera. */
export function poseToViewpoint({ position, quaternion, focus }: CameraPose): Viewpoint {
  const target = new Vector3(0, 0, -Math.max(0.5, Math.min(focus, 100)))
    .applyQuaternion(quaternion)
    .add(position);
  return { position: position.toArray(), target: target.toArray() };
}

/**
 * Repairs everything that pointed to objects that are gone. A camera then looks
 * at the last place of its target, and a shot keeps the view of its camera.
 */
export function releaseReferences(
  before: SceneData,
  after: SceneData,
): SceneData {
  const isGone = (id: ObjectId) => !after.objects[id];
  let { objects, film } = after;

  for (const id of camerasOf(after)) {
    const camera = objects[id].camera as CameraData;
    if (!targetIds(camera).some(isGone)) continue;
    let next = camera;
    const { target, focus } = camera;
    if (focus.mode === "object" && isGone(focus.objectId)) {
      const focusDistance =
        cameraPose(before, id, 0)?.focus ?? camera.focusDistance;
      next = { ...next, focus: { mode: "manual" }, focusDistance };
    }
    if (target.type === "object" && isGone(target.objectId)) {
      const point = new Vector3(...target.offset)
        .applyMatrix4(worldMatrix(before, target.objectId, 0))
        .toArray();
      next = { ...next, target: { type: "point", point }, follow: false };
    }
    objects = { ...objects, [id]: { ...objects[id], camera: next } };
  }

  const { shots, activeCameraId } = film;
  if (shots.some(({ cameraId }) => cameraId && isGone(cameraId))) {
    film = {
      ...film,
      shots: shots.map((shot, index) => {
        if (!shot.cameraId || !isGone(shot.cameraId)) return shot;
        const pose = cameraPose(before, shot.cameraId, shotStart(shots, index));
        return {
          ...shot,
          cameraId: null,
          viewpoint: pose ? poseToViewpoint(pose) : shot.viewpoint,
        };
      }),
    };
  }
  if (activeCameraId && isGone(activeCameraId)) {
    film = { ...film, activeCameraId: camerasOf(after)[0] ?? null };
  }
  return objects === after.objects && film === after.film
    ? after
    : { ...after, objects, film };
}

/** The shots that show a camera, by their place in the film. */
export function shotsOfCamera({ film }: SceneData, id: ObjectId): number[] {
  return film.shots.flatMap(({ cameraId }, index) =>
    cameraId === id ? [index] : [],
  );
}

/**
 * The transform that puts a camera at a place in the world at a certain time.
 * It leaves out the movement and the target, because they come on top.
 */
export function transformForPose(
  scene: SceneData,
  id: ObjectId,
  time: number,
  position: Vector3,
  quaternion: Quaternion,
): Transform {
  const object = scene.objects[id];
  const camera = object.camera as CameraData;
  // Take the lean off, because the camera adds it again.
  const level = quaternion
    .clone()
    .multiply(
      new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -camera.roll),
    );
  const parent = worldMatrix(scene, object.parentId, time).invert();
  const place = (at: Vector3, turn: Quaternion) => {
    const matrix = parent
      .clone()
      .multiply(new Matrix4().compose(at, turn, new Vector3(1, 1, 1)));
    return {
      ...matrixToTransform(matrix),
      scale: object.transform.scale,
    };
  };

  let transform = place(position, level);
  const isMoving = camera.move.type !== "static" || camera.follow;
  if (!isMoving) return transform;

  // The movement depends on the start, so come closer in a few steps.
  const [at, turn] = [position.clone(), level.clone()];
  for (let step = 0; step < 12; step += 1) {
    const moved = cameraPose(
      { ...scene, objects: { ...scene.objects, [id]: { ...object, transform } } },
      id,
      time,
    );
    if (!moved) break;
    at.add(position).sub(moved.position);
    // A target decides the rotation, so there is nothing to correct.
    if (camera.target.type === "none") {
      turn.premultiply(
        quaternion.clone().multiply(moved.quaternion.clone().invert()),
      );
    }
    transform = place(at, turn);
  }
  return transform;
}

export function toRotation(quaternion: Quaternion): Vector {
  const { x, y, z } = new Euler().setFromQuaternion(quaternion);
  return [x, y, z];
}
