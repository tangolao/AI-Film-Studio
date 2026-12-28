import { useEditor } from "../../../store/useEditorStore";
import { usePlayback } from "../../../store/usePlaybackStore";
import { GroundGrid, WorldAxes } from "./GroundGrid";
import SelectionHighlight from "./SelectionHighlight";
import TransformGizmo from "./TransformGizmo";

/** Things that help with editing. They never show in playback or images. */
export default function EditorHelpers() {
  const showGrid = useEditor((state) => state.showGrid);
  const showAxes = useEditor((state) => state.showAxes);
  const exporting = useEditor((state) => state.exporting);
  const playing = usePlayback((state) => state.playing);
  if (exporting || playing) return null;

  return (
    <>
      {showGrid && <GroundGrid />}
      {showAxes && <WorldAxes />}
      <SelectionHighlight />
      <TransformGizmo />
    </>
  );
}
