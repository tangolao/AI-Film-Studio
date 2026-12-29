import { CameraPair, poseOf } from "../../cinema/runtime";
import { useEditor } from "../../store/useEditorStore";
import { usePlayback } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";

/** The Three.js cameras of the camera view. */
export const viewCameras = new CameraPair();

/** What the camera view shows now: one camera, or the film with its cuts. */
export function poseOfView() {
  return poseOf(
    useScene.getState(),
    useEditor.getState().viewCameraId,
    usePlayback.getState().time,
  );
}
