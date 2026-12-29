import type { Vector } from "../scene/types";

/** One part of the timeline with its own camera position. */
export type Shot = {
  id: string;
  name: string;
  /** In seconds. */
  duration: number;
  camera: { position: Vector; target: Vector };
};

function createShot(id: string, name: string, position: Vector): Shot {
  return { id, name, duration: 5, camera: { position, target: [0, 1, 0] } };
}

export const defaultShots: Shot[] = [
  createShot("departure", "Departure", [5, 3, 7]),
  createShot("flyby", "Flyby", [7, 1.6, 0]),
  createShot("horizon", "Horizon", [-3, 4, -7]),
];
