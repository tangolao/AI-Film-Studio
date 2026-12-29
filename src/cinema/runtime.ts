import { OrthographicCamera, PerspectiveCamera, type Camera } from "three";
import type { FocusBlur } from "../rendering/imageEffects";
import type { RenderSettings } from "../rendering/types";
import type { SceneData } from "../scene/types";
import { cameraPose, filmPose, type CameraPose } from "./evaluate";
import type { ObjectId } from "../scene/types";

/* Turns camera poses into Three.js cameras. */

/** The largest blur of a cinematic camera, as a part of the picture height. */
const MAX_BLUR = 0.045;

/**
 * Two cameras that take on any pose. The 3D view, the preview, the thumbnails,
 * and the exported image each use their own pair, and never save it.
 */
export class CameraPair {
  readonly perspective = new PerspectiveCamera();
  readonly orthographic = new OrthographicCamera();

  constructor() {
    // React Three Fiber must not change the shape of these cameras.
    for (const camera of [this.perspective, this.orthographic]) {
      (camera as Camera & { manual?: boolean }).manual = true;
    }
  }

  /**
   * Shows a pose in a picture of any shape. A picture with another shape than
   * the camera cuts something off and never shows more than the camera frame.
   */
  apply(pose: CameraPose, ratio: number): PerspectiveCamera | OrthographicCamera {
    const own = pose.aspect ?? ratio;
    const crop = ratio > own ? own / ratio : 1;
    if (pose.projection === "orthographic") {
      const camera = this.orthographic;
      const half = (pose.orthoHeight / 2) * crop;
      camera.top = half;
      camera.bottom = -half;
      camera.right = half * ratio;
      camera.left = -half * ratio;
      return place(camera, pose);
    }
    const camera = this.perspective;
    camera.fov = (Math.atan(pose.halfHeight * crop) * 360) / Math.PI;
    camera.aspect = ratio;
    return place(camera, pose);
  }
}

function place<T extends PerspectiveCamera | OrthographicCamera>(
  camera: T,
  { position, quaternion, near, far }: CameraPose,
): T {
  camera.near = near;
  camera.far = far;
  camera.position.copy(position);
  camera.quaternion.copy(quaternion);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  return camera;
}

/** The blur of the project, for the free view and for shots without a camera. */
export function projectBlur(
  { effects: { depthOfField } }: RenderSettings,
  focus: number,
): FocusBlur | null {
  if (!depthOfField.enabled || depthOfField.blur === 0) return null;
  const max = depthOfField.blur * 0.02;
  return {
    distance: depthOfField.auto ? focus : depthOfField.distance,
    range: depthOfField.range,
    strength: max * 1.6,
    max,
  };
}

/** The blur for a pose. Cinematic cameras have their own depth of field. */
export function poseBlur(
  pose: CameraPose,
  render: RenderSettings,
): FocusBlur | null {
  if (!pose.blur) return projectBlur(render, pose.focus);
  const { strength, max } = pose.blur;
  if (strength <= 0 || max <= 0) return null;
  return { distance: pose.focus, range: 0, strength, max: max * MAX_BLUR };
}

/** The pose of one camera, or of the film when there is no camera. */
export function poseOf(scene: SceneData, id: ObjectId | null, time: number) {
  return cameraPose(scene, id, time) ?? filmPose(scene, time);
}
