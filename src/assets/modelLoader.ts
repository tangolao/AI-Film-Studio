import {
  Mesh,
  SkinnedMesh,
  Texture,
  type AnimationClip,
  type Group,
  type Material,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { ModelFileError, prepareModel, readSource } from "./gltfFile";
import type { AssetBundle } from "./types";

/** A loaded model. Scenes use copies of it, so it always stays the same. */
export type LoadedModel = {
  scene: Group;
  clips: AnimationClip[];
  missingFiles: string[];
  usedPaths: Set<string>;
  /** What the file says about its author. */
  source: { author: string; license: string; url: string };
};

async function createLoader(extensions: string[]) {
  const loader = new GLTFLoader();
  // The decoders are large, so they only load for models that need them.
  if (extensions.includes("KHR_draco_mesh_compression")) {
    const { getDracoLoader } = await import("./dracoLoader");
    loader.setDRACOLoader(getDracoLoader());
  }
  if (extensions.includes("EXT_meshopt_compression")) {
    const { MeshoptDecoder } = await import(
      "three/examples/jsm/libs/meshopt_decoder.module.js"
    );
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

export async function loadModel(bundle: AssetBundle): Promise<LoadedModel> {
  const model = await prepareModel(bundle);
  try {
    const loader = await createLoader(model.json.extensionsUsed ?? []);
    const gltf = await loader.parseAsync(model.content, "");
    return {
      scene: gltf.scene,
      clips: gltf.animations,
      missingFiles: model.missingFiles,
      usedPaths: model.usedPaths,
      source: readSource(model.json),
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown problem";
    throw new ModelFileError(`The model could not be read. ${reason}`);
  } finally {
    model.release();
  }
}

export function materialsOf(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

export function texturesOf(material: Material): [string, Texture][] {
  return Object.entries(material).filter(
    (entry): entry is [string, Texture] => entry[1] instanceof Texture,
  );
}

/** Frees the graphics memory of a model that nothing uses any more. */
export function disposeModel({ scene }: LoadedModel) {
  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    if (node instanceof SkinnedMesh) node.skeleton.dispose();
    for (const material of materialsOf(node)) {
      for (const [, texture] of texturesOf(material)) {
        texture.dispose();
        const image: unknown = texture.image;
        if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) {
          image.close();
        }
      }
      material.dispose();
    }
  });
}
