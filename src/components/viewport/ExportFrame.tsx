import type { CSSProperties } from "react";
import { exportShape } from "../../cinema/exportFrame";
import type { Guide } from "../../store/useEditorStore";
import { useScene } from "../../store/useSceneStore";
import CompositionGuides from "./CompositionGuides";

/** Shows which part of the free view an exported image has. */
export default function ExportFrame({ guides }: { guides: Guide[] }) {
  const render = useScene((state) => state.render);
  const shape = exportShape(render, 0);
  // Without a fixed shape, the image has the shape of the view.
  return (
    <div
      className={shape ? "export-frame" : "export-frame is-full"}
      style={{ "--shape": shape || 1 } as CSSProperties}
    >
      <CompositionGuides guides={guides} />
    </div>
  );
}
