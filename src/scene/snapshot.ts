import type { SceneData } from "./types";

/* The parts of the scene data that projects and undo steps keep. */

const partKeys: Record<keyof SceneData, true> = {
  objects: true,
  materials: true,
  rootIds: true,
  environment: true,
  render: true,
  film: true,
  sequence: true,
};
const keys = Object.keys(partKeys) as (keyof SceneData)[];

/** Copies the scene data out of the store. The parts stay the same objects. */
export function pickScene(state: SceneData): SceneData {
  return Object.fromEntries(keys.map((key) => [key, state[key]])) as SceneData;
}

export function hasSceneChanged(a: SceneData, b: SceneData) {
  return keys.some((key) => a[key] !== b[key]);
}
