import type { ModelAsset } from "../assets/types";
import type { SceneData } from "../scene/types";
import { buildScene, cinematicScenes, type SceneRecipe } from "./cinematicScenes";
import { filmScenes } from "./filmScenes";
import { sequenceFilms } from "./sequenceFilms";

/** All scenes that need starter models. */
export const readyScenes = {
  ...cinematicScenes,
  ...filmScenes,
  ...sequenceFilms,
};
export type ReadySceneId = keyof typeof readyScenes;

const recipeOf = (id: ReadySceneId): SceneRecipe => readyScenes[id];

/** The starter models that a scene needs. */
export function modelsOf(id: ReadySceneId): string[] {
  return recipeOf(id).objects.map(({ file }) => file);
}

/** Builds a scene. The models must already be in the library. */
export function buildReadyScene(
  id: ReadySceneId,
  models: Map<string, ModelAsset>,
): SceneData {
  return buildScene(recipeOf(id), models);
}
