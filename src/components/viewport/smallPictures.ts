import type { CameraPose } from "../../cinema/evaluate";
import {
  hasPendingThumbnails,
  livePreview,
  outdateThumbnails,
  takeThumbnail,
} from "../../cinema/previews";
import { sceneVersion } from "../../lighting/shadowUpdates";
import { usePlayback } from "../../store/usePlaybackStore";

/** The longer side of each picture in pixels. */
const PREVIEW_SIZE = 480;
const THUMBNAIL_SIZE = 192;

/** Milliseconds between two pictures of the live preview. */
const INTERVAL = 1000 / 24;
const SLOW_INTERVAL = 1000 / 12;
/** React and loading models need a moment after a change. */
const SETTLE_TIME = 250;
/** Thumbnails wait until the user stops to work. */
const THUMBNAIL_DELAY = 700;

type DrawPicture = (
  canvas: HTMLCanvasElement,
  pose: CameraPose,
  length: number,
  /** Another moment than the playhead. */
  time: number | null,
) => void;

/**
 * Decides when the small pictures are drawn. The live preview has its own frame
 * rate and stops when nothing changes. Thumbnails come one per frame.
 */
export function createSmallPictures() {
  let version = -1;
  let changedAt = 0;
  let drawnAt = 0;
  let lastKey = "";
  let isSettled = false;
  let hasMemory = false;

  function keyOf({ position, quaternion, halfHeight, orthoHeight, aspect, focus, blur }: CameraPose) {
    return JSON.stringify([
      position,
      quaternion,
      halfHeight,
      orthoHeight,
      aspect,
      focus,
      blur,
    ]);
  }

  return {
    draw(drawPicture: DrawPicture, isFast: boolean) {
      const now = performance.now();
      const nextVersion = sceneVersion();
      if (nextVersion !== version) {
        version = nextVersion;
        changedAt = now;
        isSettled = false;
        outdateThumbnails();
      }

      const { canvas } = livePreview;
      if (canvas && now - drawnAt >= (isFast ? INTERVAL : SLOW_INTERVAL)) {
        const pose = livePreview.pose();
        const key = pose ? keyOf(pose) : "";
        // A new canvas is empty, also when the camera is the same.
        if (key !== lastKey || canvas.dataset.drawn !== "true") isSettled = false;
        if (pose && !isSettled) {
          drawPicture(canvas, pose, isFast ? PREVIEW_SIZE : PREVIEW_SIZE * 0.6, null);
          canvas.dataset.drawn = "true";
          lastKey = key;
          drawnAt = now;
          hasMemory = true;
          isSettled = now - changedAt > SETTLE_TIME;
        }
      }

      const canRest = !usePlayback.getState().playing;
      if (canRest && now - changedAt > THUMBNAIL_DELAY) {
        const next = takeThumbnail();
        if (next?.pose) {
          drawPicture(next.canvas, next.pose, THUMBNAIL_SIZE, next.time);
          hasMemory = true;
        }
      }
    },

    /** True once after the last picture, so the memory can be freed. */
    isDone() {
      if (!hasMemory || livePreview.canvas || hasPendingThumbnails()) return false;
      hasMemory = false;
      return true;
    },
  };
}
