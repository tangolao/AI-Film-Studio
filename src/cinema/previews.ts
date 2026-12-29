import type { CameraPose } from "./evaluate";

/*
 * Small pictures of cameras next to the 3D view. Components only register a
 * canvas here. RenderLoop.tsx draws them with the renderer of the 3D view, so
 * there is no second 3D context and nothing is loaded twice.
 */

export type PreviewPose = () => CameraPose | null;

/** The live preview window. */
export const livePreview: {
  canvas: HTMLCanvasElement | null;
  pose: PreviewPose;
} = { canvas: null, pose: () => null };

const thumbnails = new Map<HTMLCanvasElement, PreviewPose>();
/** Pictures that are out of date. */
const pending = new Set<HTMLCanvasElement>();

/** Shows a camera in a canvas. The picture follows the scene after a pause. */
export function registerThumbnail(canvas: HTMLCanvasElement, pose: PreviewPose) {
  thumbnails.set(canvas, pose);
  pending.add(canvas);
  return () => {
    thumbnails.delete(canvas);
    pending.delete(canvas);
  };
}

export function outdateThumbnails() {
  for (const canvas of thumbnails.keys()) pending.add(canvas);
}

export function takeThumbnail() {
  const [canvas] = pending;
  if (!canvas) return null;
  pending.delete(canvas);
  return { canvas, pose: thumbnails.get(canvas)?.() ?? null };
}

export function hasPendingThumbnails() {
  return pending.size > 0;
}
