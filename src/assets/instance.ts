import { SkinnedMesh, type AnimationClip, type Object3D } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { LoadedModel } from "./modelLoader";

export type ModelCopy = { scene: Object3D; clips: AnimationClip[] };

/**
 * Copies a model for one scene object. Shapes and materials are shared, but
 * each copy has its own bones and morph values, so copies move independently.
 */
export function createInstance({ scene, clips }: LoadedModel): ModelCopy {
  const copy = clone(scene);
  copy.traverse((node) => {
    // The studio uses this key to find scene objects.
    delete node.userData.objectId;
    // Three.js measures a skinned mesh once, but its pose changes.
    if (node instanceof SkinnedMesh) node.frustumCulled = false;
  });
  return { scene: copy, clips };
}

/** Frees only what belongs to this copy. */
export function disposeInstance({ scene }: ModelCopy) {
  scene.traverse((node) => {
    if (node instanceof SkinnedMesh) node.skeleton.dispose();
  });
}
