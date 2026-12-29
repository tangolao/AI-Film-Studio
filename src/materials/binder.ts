import type { Material, Mesh, Object3D } from "three";
import { materialsOf } from "../assets/modelLoader";
import { AssetFileError } from "../assets/storage";
import { applyShadowFlags } from "../lighting/shadows";
import { refreshShadows } from "../lighting/shadowUpdates";
import type { SceneData } from "../scene/types";
import { findAsset, useAssets } from "../store/useAssetStore";
import { useScene } from "../store/useSceneStore";
import { LiveMaterial } from "./liveMaterial";
import { collectParts, winningPart } from "./parts";
import type { PartKey, SceneMaterial } from "./types";

/** The file of a library texture. Broken files count as missing. */
export function findTextureHash(assetId: string): string | null {
  const asset = findAsset(assetId);
  if (asset?.type !== "texture") return null;
  return useAssets.getState().problems[asset.fileHash] ? null : asset.fileHash;
}

export function reportTextureError(hash: string, error: unknown) {
  const reason = error instanceof AssetFileError ? error.reason : "damaged";
  useAssets.getState().setProblem(hash, reason);
}

type Originals = {
  meshes: Mesh[];
  materials: Material[];
  /** The original slots of each mesh. */
  slotsOf: number[][];
};
const boundObjects = new WeakMap<Object3D, Originals>();

const slotOfMesh = new WeakMap<Object3D, number>();

/** The material slot of a mesh in the 3D view. */
export function partOfMesh(mesh: Object3D): PartKey {
  return `material:${slotOfMesh.get(mesh) ?? 0}`;
}

/** The original materials of a scene object that shows other ones now. */
export function originalsOf(node: Object3D): Originals | null {
  let found: Originals | null = null;
  node.traverse((child) => {
    // Other scene objects can be inside this one.
    found ??= boundObjects.get(child) ?? null;
  });
  return found;
}

/**
 * Connects the meshes of one scene object with the materials in the scene data.
 * It works outside of React, so dragging a slider only changes one material.
 * Returns the cleanup function, which brings back the original materials.
 */
export function bindMaterials(
  objectId: string,
  root: Object3D,
  startsAtBottom: boolean,
): () => void {
  const { meshes, materials: originals } = collectParts(root);
  const slotsOf = meshes.map((mesh) =>
    materialsOf(mesh).map((item) => originals.indexOf(item)),
  );
  meshes.forEach((mesh, index) => slotOfMesh.set(mesh, slotsOf[index][0]));
  boundObjects.set(root, { meshes, materials: originals, slotsOf });
  const live = new Map<string, { material: LiveMaterial; data: SceneMaterial }>();

  function materialFor(data: SceneMaterial, slot: number): Material {
    // Each original needs its own version of a shared material.
    const key = `${data.id}-${slot}`;
    const known = live.get(key);
    if (known) {
      if (known.data !== data) known.material.update(data.style);
      known.data = data;
      return known.material.material;
    }
    const material = new LiveMaterial(data.style, {
      original: originals[slot],
      startsAtBottom,
      findHash: findTextureHash,
      onTextureError: reportTextureError,
    });
    live.set(key, { material, data });
    return material.material;
  }

  function update({ objects, materials }: SceneData) {
    const assigned = objects[objectId]?.materials ?? {};
    const used = new Set<string>();

    meshes.forEach((mesh, index) => {
      const next = slotsOf[index].map((slot) => {
        const part = winningPart(assigned, index, slot);
        const data = part && materials[assigned[part] as string];
        if (!data) return originals[slot];
        used.add(`${data.id}-${slot}`);
        return materialFor(data, slot);
      });
      mesh.material = Array.isArray(mesh.material) ? next : next[0];
    });
    applyShadowFlags(
      meshes,
      objects[objectId]?.castShadow ?? true,
      objects[objectId]?.receiveShadow ?? true,
    );

    for (const [key, { material }] of live) {
      if (used.has(key)) continue;
      material.dispose();
      live.delete(key);
    }
  }

  update(useScene.getState());
  refreshShadows();
  const stopScene = useScene.subscribe((state, previous) => {
    const [next, last] = [state.objects[objectId], previous.objects[objectId]];
    const isChanged =
      state.materials !== previous.materials ||
      next?.materials !== last?.materials ||
      next?.castShadow !== last?.castShadow ||
      next?.receiveShadow !== last?.receiveShadow;
    if (isChanged) update(state);
  });
  // A texture can appear later, for example after the user found its file.
  const stopAssets = useAssets.subscribe((state, previous) => {
    const isChanged =
      state.problems !== previous.problems ||
      state.records !== previous.records;
    if (!isChanged || live.size === 0) return;
    for (const { material, data } of live.values()) material.update(data.style);
    update(useScene.getState());
  });

  return () => {
    stopScene();
    stopAssets();
    meshes.forEach((mesh, index) => {
      const back = slotsOf[index].map((slot) => originals[slot]);
      mesh.material = Array.isArray(mesh.material) ? back : back[0];
    });
    for (const { material } of live.values()) material.dispose();
    live.clear();
    boundObjects.delete(root);
    refreshShadows();
  };
}
