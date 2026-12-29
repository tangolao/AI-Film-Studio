import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { worldMatrix } from "../scene/matrices";
import type { ObjectId, SceneData, Vector } from "../scene/types";

/* A light shines along its own negative Z axis. */

const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(1, 0, 0);

/** The rotation that turns a light at one point toward another point. */
function turnToward(from: Vector3, to: Vector3) {
  const direction = to.clone().sub(from);
  // Straight up or down needs another axis for the roll.
  const isVertical = Math.hypot(direction.x, direction.z) < 1e-5;
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().lookAt(from, to, isVertical ? SIDE : UP),
  );
}

function toRotation(quaternion: Quaternion): Vector {
  const { x, y, z } = new Euler().setFromQuaternion(quaternion);
  return [x, y, z];
}

export function rotationToward(from: Vector, to: Vector): Vector {
  return toRotation(turnToward(new Vector3(...from), new Vector3(...to)));
}

/** The point that a light looks at, in world space. */
export function lightTarget(
  scene: SceneData,
  id: ObjectId,
  time: number,
): Vector | null {
  const light = scene.objects[id]?.light;
  if (!light) return null;
  const matrix = worldMatrix(scene, id, time);
  const direction = new Vector3(0, 0, -1).transformDirection(matrix);
  return new Vector3()
    .setFromMatrixPosition(matrix)
    .addScaledVector(direction, light.aimDistance)
    .toArray();
}

/** The rotation and distance that point a light at a place in the world. */
export function aimAt(
  scene: SceneData,
  id: ObjectId,
  target: Vector,
  time: number,
) {
  const from = new Vector3().setFromMatrixPosition(
    worldMatrix(scene, id, time),
  );
  const to = new Vector3(...target);
  const distance = from.distanceTo(to);
  if (distance < 0.01) return null;

  const parent = new Quaternion();
  worldMatrix(scene, scene.objects[id].parentId, time).decompose(
    new Vector3(),
    parent,
    new Vector3(),
  );
  return {
    distance,
    rotation: toRotation(parent.invert().multiply(turnToward(from, to))),
  };
}

/** The direction to the sun from its place in the sky, in degrees. */
export function sunDirection(azimuth: number, elevation: number): Vector3 {
  const [around, up] = [azimuth, elevation].map((value) =>
    (value * Math.PI) / 180,
  );
  return new Vector3(
    Math.sin(around) * Math.cos(up),
    Math.sin(up),
    Math.cos(around) * Math.cos(up),
  );
}
