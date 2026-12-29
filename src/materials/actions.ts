import { importTextures } from "../assets/library";
import { edit } from "../history/history";
import { isLocked } from "../scene/hierarchy";
import { patchObject } from "../scene/operations";
import { getNode } from "../scene/runtime";
import { selectedIds } from "../scene/selection";
import type { SceneData, SceneObject } from "../scene/types";
import { useMaterials } from "../store/useMaterialStore";
import { useScene } from "../store/useSceneStore";
import { readEmbeddedTexture } from "./embeddedTextures";
import {
  assignStyle,
  changeStyle,
  linkMaterial,
  makeUnique,
  materialOf,
  resetStyle,
  shareMaterial,
  standaloneStyle,
  type MaterialTarget,
} from "./changes";
import { originalOfPart, type ModelParts } from "./parts";
import { defaultValues, originalStyle, resolveStyle } from "./style";
import type {
  MaterialId,
  MaterialKey,
  MaterialStyle,
  MaterialType,
  MaterialValues,
  PartKey,
  TextureSettings,
  TextureSlot,
} from "./types";

/* What the user can do with materials. Every change is an undo step. */

function objectOf({ objectId }: MaterialTarget): SceneObject | undefined {
  return useScene.getState().objects[objectId];
}

/** Only simple shapes and imported models have materials to edit. */
export function hasMaterials(object?: SceneObject) {
  return !!object?.geometry || object?.asset?.source === "library";
}

/**
 * The parts that decide the look of a part when it has no own material. For a
 * mesh these are its material slot and the whole object.
 */
export function largerParts(part: PartKey, parts: ModelParts | null): PartKey[] {
  if (part === "all") return [];
  if (part.startsWith("material:")) return ["all"];
  const mesh = parts?.meshes[Number(part.split(":")[1])];
  const slots = (mesh?.materials ?? []).map(
    (index): PartKey => `material:${index}`,
  );
  return [...slots, "all"];
}

function change(
  target: MaterialTarget,
  label: string,
  next: (scene: SceneData) => SceneData,
  mergeKey?: string,
) {
  const scene = useScene.getState();
  const object = objectOf(target);
  if (!object || isLocked(scene, target.objectId)) return;
  edit(`${label} of ${object.name}`, next(scene), {
    mergeKey: mergeKey && `${target.objectId}.${target.part}.${mergeKey}`,
  });
}

function changeOwn(
  target: MaterialTarget,
  parts: ModelParts | null,
  label: string,
  update: (style: MaterialStyle) => MaterialStyle,
  mergeKey?: string,
) {
  const name =
    (parts && originalOfPart(parts, target.part)?.name) || "Material";
  change(
    target,
    label,
    (scene) =>
      changeStyle(scene, target, largerParts(target.part, parts), name, update),
    mergeKey,
  );
}

const valueLabels: Partial<Record<MaterialKey, string>> = {
  aoIntensity: "ambient occlusion",
  normalScale: "normal strength",
  alphaTest: "alpha cutoff",
  emissiveIntensity: "emissive intensity",
  bumpScale: "bump strength",
  displacementScale: "displacement",
  clearcoatRoughness: "clearcoat roughness",
  doubleSided: "double-sided rendering",
  flatShading: "flat shading",
  ior: "index of refraction",
  bands: "shading bands",
  shade: "shadow brightness",
};

export function valueLabel(key: MaterialKey) {
  return valueLabels[key] ?? key;
}

/* Changes to a style. The material library uses them too. */

export function withValues(
  style: MaterialStyle,
  patch: Partial<MaterialValues>,
): MaterialStyle {
  const values = { ...style.values, ...patch };
  // Opacity has no effect on a material that is not transparent.
  if (patch.opacity !== undefined && patch.opacity < 1) {
    values.transparent = true;
  }
  return { ...style, values };
}

export function withoutValue(
  style: MaterialStyle,
  start: MaterialStyle | null,
  key: MaterialKey,
): MaterialStyle {
  const values = { ...style.values };
  const first = start?.values[key];
  if (first === undefined) delete values[key];
  else Object.assign(values, { [key]: first });
  return { ...style, values };
}

export function withTexture(
  style: MaterialStyle,
  slot: TextureSlot,
  settings: TextureSettings | null | undefined,
  current: MaterialValues,
): MaterialStyle {
  const textures = { ...style.textures };
  if (settings === undefined) delete textures[slot];
  else textures[slot] = settings;

  // These values are multiplied with the texture, so zero would hide it.
  const values = { ...style.values };
  if (settings && !style.textures[slot]) {
    if (slot === "emissive" && current.emissive === "#000000") {
      values.emissive = "#ffffff";
    }
    if (slot === "roughness") values.roughness = 1;
    if (slot === "metalness") values.metalness = 1;
    if (slot === "alpha") values.transparent = true;
    // The start value of Three.js moves the surface by a whole meter.
    if (slot === "displacement" && values.displacementScale === undefined) {
      values.displacementScale = defaultValues.displacementScale;
    }
  }
  return { ...style, textures, values };
}

/* Changes to a part of an object */

export function setMaterialValues(
  target: MaterialTarget,
  parts: ModelParts | null,
  patch: Partial<MaterialValues>,
) {
  const keys = Object.keys(patch) as MaterialKey[];
  changeOwn(
    target,
    parts,
    `Change ${keys.map(valueLabel).join(" and ")}`,
    (style) => withValues(style, patch),
    keys.join(),
  );
}

export function resetMaterialValue(
  target: MaterialTarget,
  parts: ModelParts | null,
  key: MaterialKey,
) {
  const start = materialOf(useScene.getState(), target)?.start ?? null;
  changeOwn(target, parts, `Reset ${valueLabel(key)}`, (style) =>
    withoutValue(style, start, key),
  );
}

/** Undefined brings the original texture back, and null shows none. */
export function setMaterialTexture(
  target: MaterialTarget,
  parts: ModelParts | null,
  slot: TextureSlot,
  settings: TextureSettings | null | undefined,
  isNewTexture = true,
) {
  const original = parts && originalOfPart(parts, target.part);
  changeOwn(
    target,
    parts,
    isNewTexture ? `Change ${slot} texture` : `Move ${slot} texture`,
    (style) =>
      withTexture(style, slot, settings, resolveStyle(style, original).values),
    isNewTexture ? undefined : `texture.${slot}`,
  );
}

export function setMaterialType(
  target: MaterialTarget,
  parts: ModelParts | null,
  type: MaterialType,
) {
  const original = parts && originalOfPart(parts, target.part);
  changeOwn(target, parts, "Change material type", (style) => ({
    ...style,
    // The own type of the model needs no change.
    type: style.base === "original" && original?.type === type ? null : type,
  }));
}

export function resetMaterial(target: MaterialTarget) {
  change(target, "Reset material", (scene) => resetStyle(scene, target));
}

export function restoreOriginal(target: MaterialTarget) {
  change(target, "Restore original material", (scene) =>
    linkMaterial(scene, target, null),
  );
}

/** A material for the whole object replaces the materials of its parts. */
function clearParts(scene: SceneData, objectId: string) {
  return patchObject(scene, objectId, { materials: {} });
}

/** Gives each object its own copy of a look. */
export function applyMaterial(
  targets: MaterialTarget[],
  style: MaterialStyle,
  name: string,
) {
  const scene = useScene.getState();
  const editable = targets.filter(
    ({ objectId }) =>
      hasMaterials(scene.objects[objectId]) && !isLocked(scene, objectId),
  );
  if (editable.length === 0) return false;
  let next: SceneData = scene;
  for (const target of editable) {
    if (target.part === "all") next = clearParts(next, target.objectId);
    next = assignStyle(next, target, style, name, style);
  }
  edit(`Apply ${name}`, next);
  return true;
}

/**
 * The parts that a material from the library goes to: the open part of the
 * active object, and the whole of the other selected objects.
 */
export function selectedTargets(): MaterialTarget[] {
  const ids = selectedIds();
  const { part } = useMaterials.getState();
  return ids.map((objectId, index) => ({
    objectId,
    part: index === ids.length - 1 ? part : "all",
  }));
}

export function shareMaterialOf(target: MaterialTarget, name: string) {
  change(target, `Share ${name}`, (scene) =>
    shareMaterial(scene, target, name),
  );
}

export function linkSharedMaterial(target: MaterialTarget, id: MaterialId) {
  const { materials } = useScene.getState();
  if (!materials[id]?.shared) return;
  change(target, `Use ${materials[id].name}`, (scene) =>
    linkMaterial(
      target.part === "all" ? clearParts(scene, target.objectId) : scene,
      target,
      id,
    ),
  );
}

export function makeMaterialUnique(target: MaterialTarget) {
  change(target, "Make material unique", (scene) => makeUnique(scene, target));
}

/* Copy and paste */

export function copyMaterial(target: MaterialTarget, parts: ModelParts | null) {
  const scene = useScene.getState();
  const part = [target.part, ...largerParts(target.part, parts)].find((item) =>
    materialOf(scene, { ...target, part: item }),
  );
  const material = part ? materialOf(scene, { ...target, part }) : null;
  const original = parts && originalOfPart(parts, target.part);
  const style = material?.style ?? originalStyle;
  useMaterials.setState({
    copied: {
      name: material?.name ?? original?.name ?? "Material",
      // Another model has other originals, so the copy carries all values.
      style: standaloneStyle(style, original),
      sourceAsset: assetIdOf(objectOf(target)),
      changes: style,
    },
  });
}

function assetIdOf(object?: SceneObject) {
  return object?.asset?.id ?? object?.geometry ?? null;
}

export function pasteMaterial(target: MaterialTarget) {
  const { copied } = useMaterials.getState();
  if (!copied) return;
  // On the same model, the changes are enough and the textures inside stay.
  const isSameModel = copied.sourceAsset === assetIdOf(objectOf(target));
  applyMaterial(
    [target],
    isSameModel ? copied.changes : copied.style,
    copied.name,
  );
}

/* Textures inside a model */

/**
 * Saves the textures of an original material as library assets. A preset needs
 * this, because it must work without the model.
 */
export async function withLibraryTextures(
  target: MaterialTarget,
  style: MaterialStyle,
  parts: ModelParts | null,
): Promise<MaterialStyle> {
  const original = parts && originalOfPart(parts, target.part);
  const { embedded } = resolveStyle(style, original);
  const result = standaloneStyle(style, original);
  const root = getNode(target.objectId);
  if (!root) return result;

  for (const slot of Object.keys(embedded) as TextureSlot[]) {
    const found = await readEmbeddedTexture(root, target.part, slot);
    if (!found) continue;
    const { added, existing } = await importTextures([
      {
        file: found.file,
        details: { name: `${original?.name ?? "Model"} ${slot}` },
      },
    ]);
    const asset = added[0] ?? existing[0];
    if (asset) result.textures[slot] = { ...found.settings, assetId: asset.id };
  }
  return result;
}
