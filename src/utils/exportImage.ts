import { viewportRuntime } from "../scene/runtime";
import { usePlayback } from "../store/usePlaybackStore";
import { useProject } from "../store/useProjectStore";
import { useUi } from "../store/useUiStore";
import { safeFileName } from "./fileName";

/** Saves the final image as a PNG file, without the grid, icons, or gizmo. */
export function exportImage() {
  const { notify } = useUi.getState();
  usePlayback.getState().update({ playing: false });

  try {
    const image = viewportRuntime.capture?.();
    if (image && !image.url.startsWith("data:image/png")) {
      throw new Error("The browser could not save this image.");
    }
    if (!image) {
      notify("The 3D view is not ready. Wait a moment, then export again.");
      return;
    }
    const link = document.createElement("a");
    link.href = image.url;
    link.download = `${safeFileName(useProject.getState().name)}-${Date.now()}.png`;
    link.click();
    notify(`Exported PNG at ${image.width} × ${image.height}`);
  } catch {
    notify("This image is too large for the graphics card. Choose a smaller size.");
  }
}
