import { useStudio } from "../store/useStudioStore";
import { useUi } from "../store/useUiStore";

function nextFrame() {
  return new Promise<void>((done) => requestAnimationFrame(() => done()));
}

/** Saves the current 3D view as a PNG file without the transform gizmo. */
export async function exportImage() {
  useStudio.getState().update({ selected: false, playing: false });
  // Wait until the scene is drawn again without the gizmo.
  await nextFrame();
  await nextFrame();

  const { notify } = useUi.getState();
  const canvas = document.querySelector<HTMLCanvasElement>("#viewport canvas");
  if (!canvas) {
    notify("The 3D view is not ready. Wait a moment, then export again.");
    return;
  }

  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = `RiverRun-${Date.now()}.png`;
  link.click();
  notify(`Exported PNG at ${canvas.width} × ${canvas.height}`);
}
