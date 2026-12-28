import type { MotionId, Vector } from "./types";

/**
 * Returns the offset of a procedural motion. The 3D view and the hierarchy math
 * both use this function, so they always agree about where an object is.
 */
export function motionOffset(
  motion: MotionId,
  time: number,
  altitude: number,
): Vector {
  switch (motion) {
    case "hover":
      return [
        0.48 * Math.sin(time),
        altitude + 0.11 * Math.sin(time * 3),
        0.8 * Math.sin(time * 0.85),
      ];
  }
}
