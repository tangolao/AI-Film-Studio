import { useEditor } from "../../../store/useEditorStore";
import { usePlayback } from "../../../store/usePlaybackStore";
import CameraHelpers from "./CameraHelpers";
import { GroundGrid, WorldAxes } from "./GroundGrid";
import LightHelpers from "./LightHelpers";
import MotionPaths from "./MotionPaths";
import SelectionHighlight from "./SelectionHighlight";
import TransformGizmo from "./TransformGizmo";

/** Things that help with editing. They never show in playback or images. */
export default function EditorHelpers() {
  const showGrid = useEditor((state) => state.showGrid);
  const showAxes = useEditor((state) => state.showAxes);
  const showCameras = useEditor((state) => state.showCameras);
  const showLights = useEditor((state) => state.showLights);
  const playing = usePlayback((state) => state.playing);
  if (playing) return null;

  return (
    <>
      {showGrid && <GroundGrid />}
      {showAxes && <WorldAxes />}
      {showLights && <LightHelpers />}
      {showCameras && <CameraHelpers />}
      <MotionPaths />
      <SelectionHighlight />
      <TransformGizmo />
    </>
  );
}
