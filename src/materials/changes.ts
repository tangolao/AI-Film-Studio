import { createId } from "../scene/factory";
import { patchObject, removeUnusedMaterials } from "../scene/operations";
import type { ObjectId, SceneData } from "../scene/types";
import type { OriginalMaterial } from "./style";
import {
  originalStyle,
  resolveStyle,
  typeTextures,
  typeValues,
} from "./style";
import type {
  MaterialId,
  MaterialStyle,
  PartKey,
  SceneMaterial,
} from "./types";

/*
 * Pure functions that change the materials of a scene. Each one returns a new
 * scene. The original material of a model is never part of the scene data, so
 * nothing here can change it.
 */

export type MaterialTarget = { objectId: ObjectId; part: PartKey };

export function materialOf(
  scene: SceneData,
  { objectId, part }: MaterialTarget,
): SceneMaterial | null {
  const id = scene.objects[objectId]?.materials[part];
  return id ? (scene.materials[id] ?? null) : null;
}

/** The style that a part shows, also when it comes from a larger part. */
export function inheritedStyle(
  scene: SceneData,
  target: MaterialTarget,
  larger: PartKey[],
): SceneMaterial | null {
  for (const part of [target.part, ...larger]) {
    const material = materialOf(scene, { ...target, part });
    if (material) return material;
  }
  return null;
}

/** Points a part to a material, or back to the original with null. */
export function linkMaterial(
  scene: SceneData,
  { objectId, part }: MaterialTarget,
  materialId: MaterialId | null,
): SceneData {
  const object = scene.objects[objectId];
  if (!object) return scene;
  const materials = { ...object.materials };
  if (materialId) materials[part] = materialId;
  else delete materials[part];
  return removeUnusedMaterials(patchObject(scene, objectId, { materials }));
}

/** Gives a part its own new material. */
export function assignStyle(
  scene: SceneData,
  target: MaterialTarget,
  style: MaterialStyle,
  name: string,
  start: MaterialStyle | null = null,
): SceneData {
  const material: SceneMaterial = {
    id: createId(),
    name,
    shared: false,
    style: structuredClone(style),
    start: start && structuredClone(start),
  };
  const added = {
    ...scene,
    materials: { ...scene.materials, [material.id]: material },
  };
  return linkMaterial(added, target, material.id);
}

function patchMaterial(
  scene: SceneData,
  id: MaterialId,
  patch: Partial<SceneMaterial>,
): SceneData {
  return {
    ...scene,
    materials: {
      ...scene.materials,
      [id]: { ...scene.materials[id], ...patch },
    },
  };
}

/**
 * Changes the style of a part. A part without its own material first gets one,
 * so the change cannot reach other objects. A shared material changes for all
 * objects that share it.
 */
export function changeStyle(
  scene: SceneData,
  target: MaterialTarget,
  larger: PartKey[],
  name: string,
  change: (style: MaterialStyle) => MaterialStyle,
): SceneData {
  const own = materialOf(scene, target);
  if (own) {
    const style = change(own.style);
    // Without any change left, the original can come back.
    const isEmpty =
      !own.shared &&
      own.start === null &&
      JSON.stringify(style) === JSON.stringify(originalStyle) &&
      larger.every((part) => !materialOf(scene, { ...target, part }));
    return isEmpty
      ? linkMaterial(scene, target, null)
      : patchMaterial(scene, own.id, { style });
  }
  const inherited = inheritedStyle(scene, target, larger);
  const style = change(inherited?.style ?? originalStyle);
  return assignStyle(scene, target, style, name, inherited?.start ?? null);
}

/** Brings the look back that the material had before the changes. */
export function resetStyle(
  scene: SceneData,
  target: MaterialTarget,
): SceneData {
  const own = materialOf(scene, target);
  if (!own) return scene;
  if (!own.start && !own.shared) return linkMaterial(scene, target, null);
  return patchMaterial(scene, own.id, {
    style: structuredClone(own.start ?? originalStyle),
  });
}

/** Lets other objects use the material of a part. */
export function shareMaterial(
  scene: SceneData,
  target: MaterialTarget,
  name: string,
): SceneData {
  const own = materialOf(scene, target);
  if (own) return patchMaterial(scene, own.id, { shared: true, name });
  const next = assignStyle(scene, target, originalStyle, name);
  const id = next.objects[target.objectId].materials[target.part];
  return id ? patchMaterial(next, id, { shared: true }) : scene;
}

/** Turns a shared material into a copy that only this part uses. */
export function makeUnique(
  scene: SceneData,
  target: MaterialTarget,
): SceneData {
  const own = materialOf(scene, target);
  if (!own?.shared) return scene;
  return assignStyle(scene, target, own.style, own.name, own.start);
}

/** Counts the objects that show a material. */
export function countUsers(scene: SceneData, id: MaterialId) {
  return Object.values(scene.objects).filter((object) =>
    Object.values(object.materials).includes(id),
  ).length;
}

/**
 * Turns a style into one that does not need the original model. Textures inside
 * the model must be saved in the library first.
 */
export function standaloneStyle(
  style: MaterialStyle,
  original: OriginalMaterial | null,
): MaterialStyle {
  const { type, values } = resolveStyle(style, original);
  const textures = Object.entries(style.textures).filter(
    ([slot, settings]) =>
      settings && typeTextures[type].some((item) => item === slot),
  );
  return {
    base: "blank",
    type,
    values: Object.fromEntries(
      typeValues[type].map((key) => [key, values[key]]),
    ),
    textures: Object.fromEntries(textures),
  };
}
