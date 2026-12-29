import { Box3, Sphere, Vector3, type PerspectiveCamera } from "three";

/** From the front, a little to the side, and a little from above. */
export const PREVIEW_DIRECTION = new Vector3(0.55, 0.38, 1).normalize();

/** Finds the camera position that shows a whole box. */
export function cameraForBox(
  box: Box3,
  { fov, aspect }: Pick<PerspectiveCamera, "fov" | "aspect">,
  direction = PREVIEW_DIRECTION,
) {
  const { center, radius } = box.getBoundingSphere(new Sphere());
  const safeRadius = Math.max(radius, 0.001);
  const halfAngle = (fov * Math.PI) / 360;
  const narrow = Math.atan(Math.tan(halfAngle) * Math.min(1, aspect));
  const distance = (safeRadius / Math.sin(narrow)) * 1.05;
  return {
    target: center.clone(),
    position: center.clone().addScaledVector(direction, distance),
    distance,
    near: distance / 100,
    far: distance * 100,
  };
}
