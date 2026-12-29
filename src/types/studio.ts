import type { Shot } from "../cinema/types";
import type { Vector } from "../scene/types";

export type { Shot };

/** The flight between shots without a camera, as in the first versions. */
export const viewpointFlight = { type: "smooth", duration: 1.8 } as const;

/** Creates a shot that shows a fixed place instead of a camera. */
export function createViewpointShot(
  id: string,
  name: string,
  position: Vector,
  target: Vector = [0, 1, 0],
): Shot {
  return {
    id,
    name,
    duration: 5,
    cameraId: null,
    viewpoint: { position, target },
    transition: viewpointFlight,
  };
}

export const defaultShots: Shot[] = [
  createViewpointShot("departure", "Departure", [5, 3, 7]),
  createViewpointShot("flyby", "Flyby", [7, 1.6, 0]),
  createViewpointShot("horizon", "Horizon", [-3, 4, -7]),
];
