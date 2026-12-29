import { DoubleSide, MeshStandardMaterial } from "three";
import type { PrimitiveKind } from "../scene/types";
import type { ModelParts } from "./parts";
import { describeMaterial } from "./runtime";
import { defaultValues } from "./style";

/* The original materials of the simple shapes. All shapes share them. */

const { color, roughness, metalness } = defaultValues;

const solid = new MeshStandardMaterial({
  name: "Material",
  color,
  roughness,
  metalness,
});
// A flat shape is visible from both sides.
const flat = solid.clone();
flat.side = DoubleSide;

/** The base for materials in the library preview. */
export const previewOriginal = solid;

export function primitiveMaterial(kind: PrimitiveKind) {
  return kind === "plane" ? flat : solid;
}

export function primitiveParts(kind: PrimitiveKind): ModelParts {
  return {
    meshes: [{ index: 0, name: "Shape", materials: [0], hasUv: true }],
    materials: [describeMaterial(primitiveMaterial(kind))],
  };
}
