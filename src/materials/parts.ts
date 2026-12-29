import { Mesh, type Material, type Object3D } from "three";
import { materialsOf } from "../assets/modelLoader";
import { describeMaterial } from "./runtime";
import type { OriginalMaterial } from "./style";
import type { ObjectMaterials, PartKey } from "./types";

/*
 * Names the parts of a model that can have their own material. The numbers come
 * from the order in the file, so they are the same in every copy of a model.
 */

export type MeshPart = {
  index: number;
  name: string;
  /** The material slots of this mesh. */
  materials: number[];
  /** Textures need these coordinates. */
  hasUv: boolean;
};

export type ModelParts = {
  meshes: MeshPart[];
  materials: OriginalMaterial[];
};

/** Lists all meshes and each material once. */
export function collectParts(root: Object3D) {
  const meshes: Mesh[] = [];
  const materials: Material[] = [];
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    meshes.push(node);
    for (const material of materialsOf(node)) {
      if (!materials.includes(material)) materials.push(material);
    }
  });
  return { meshes, materials };
}

const described = new WeakMap<Object3D, ModelParts>();

export function describeParts(root: Object3D): ModelParts {
  const known = described.get(root);
  if (known) return known;
  const { meshes, materials } = collectParts(root);
  const parts: ModelParts = {
    meshes: meshes.map((mesh, index) => ({
      index,
      name: mesh.name || `Mesh ${index + 1}`,
      materials: materialsOf(mesh).map((item) => materials.indexOf(item)),
      hasUv: mesh.geometry.hasAttribute("uv"),
    })),
    materials: materials.map((material, index) => {
      const details = describeMaterial(material);
      return { ...details, name: details.name || `Material ${index + 1}` };
    }),
  };
  described.set(root, parts);
  return parts;
}

/** The part whose material a mesh really shows, or null for the original. */
export function winningPart(
  assigned: ObjectMaterials,
  mesh: number,
  material: number,
): PartKey | null {
  const candidates: PartKey[] = [`mesh:${mesh}`, `material:${material}`, "all"];
  return candidates.find((part) => assigned[part] !== undefined) ?? null;
}

/** The original material that a part starts from. */
export function originalOfPart(parts: ModelParts, part: PartKey) {
  const [kind, number] = part.split(":");
  const index =
    kind === "mesh"
      ? (parts.meshes[Number(number)]?.materials[0] ?? -1)
      : Number(number ?? 0);
  return parts.materials[index] ?? null;
}

/** The meshes that a part covers. */
export function meshesOfPart(parts: ModelParts, part: PartKey): MeshPart[] {
  const [kind, number] = part.split(":");
  if (kind === "all") return parts.meshes;
  return parts.meshes.filter((mesh) =>
    kind === "mesh"
      ? mesh.index === Number(number)
      : mesh.materials.includes(Number(number)),
  );
}

/** Finds which parts exist. A replaced model file can have fewer parts. */
export function hasPart(parts: ModelParts, part: PartKey) {
  const [kind, number] = part.split(":");
  if (kind === "all") return true;
  const list = kind === "mesh" ? parts.meshes : parts.materials;
  return Number(number) < list.length;
}
