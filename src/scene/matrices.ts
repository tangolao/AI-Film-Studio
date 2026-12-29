import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { motionOffset } from "./motion";
import type { ObjectId, SceneData, SceneObject, Transform } from "./types";

export const MIN_SCALE = 0.001;

export function transformToMatrix(transform: Transform): Matrix4 {
  return new Matrix4().compose(
    new Vector3(...transform.position),
    new Quaternion().setFromEuler(new Euler(...transform.rotation)),
    new Vector3(...transform.scale),
  );
}

export function matrixToTransform(matrix: Matrix4): Transform {
  const position = new Vector3();
  const quaternion = new Quaternion();
  const scale = new Vector3();
  matrix.decompose(position, quaternion, scale);
  const rotation = new Euler().setFromQuaternion(quaternion);

  return {
    position: position.toArray(),
    rotation: [rotation.x, rotation.y, rotation.z],
    scale: [
      Math.max(MIN_SCALE, scale.x),
      Math.max(MIN_SCALE, scale.y),
      Math.max(MIN_SCALE, scale.z),
    ],
  };
}

function motionMatrix(data: SceneData, object: SceneObject, time: number) {
  const matrix = new Matrix4();
  if (object.motion) {
    const { altitude } = data.environment;
    matrix.setPosition(...motionOffset(object.motion, time, altitude));
  }
  return matrix;
}

/** Calculates where an object is in the world from the scene data alone. */
export function worldMatrix(
  data: SceneData,
  id: ObjectId | null,
  time: number,
): Matrix4 {
  const object = id ? data.objects[id] : undefined;
  if (!object) return new Matrix4();
  return worldMatrix(data, object.parentId, time)
    .multiply(motionMatrix(data, object, time))
    .multiply(transformToMatrix(object.transform));
}

/** Finds the transform that keeps an object in place under a new parent. */
export function transformUnderParent(
  data: SceneData,
  id: ObjectId,
  parentId: ObjectId | null,
  time: number,
): Transform {
  const parent = worldMatrix(data, parentId, time).multiply(
    motionMatrix(data, data.objects[id], time),
  );
  return matrixToTransform(
    parent.invert().multiply(worldMatrix(data, id, time)),
  );
}
