import { useEditor } from "../store/useEditorStore";
import { usePlayback } from "../store/usePlaybackStore";
import { useProject } from "../store/useProjectStore";
import { useUi } from "../store/useUiStore";
import { safeFileName } from "./fileName";

function nextFrame() {
  return new Promise<void>((done) => requestAnimationFrame(() => done()));
}

/** Saves the 3D view as a PNG file without the grid, gizmo, or selection. */
export async function exportImage() {
  const { update } = useEditor.getState();
  const { notify } = useUi.getState();
  usePlayback.getState().update({ playing: false });
  update({ exporting: true });

  try {
    // Wait until the scene is drawn again without the helpers.
    await nextFrame();
    await nextFrame();

    const canvas = document.querySelector<HTMLCanvasElement>(
      "#viewport canvas",
    );
    if (!canvas) {
      notify("The 3D view is not ready. Wait a moment, then export again.");
      return;
    }

    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${safeFileName(useProject.getState().name)}-${Date.now()}.png`;
    link.click();
    notify(`Exported PNG at ${canvas.width} × ${canvas.height}`);
  } finally {
    update({ exporting: false });
  }
}
