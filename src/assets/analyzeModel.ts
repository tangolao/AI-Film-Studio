import { Box3, Color, Mesh, SkinnedMesh, type Texture } from "three";
import { materialsOf, texturesOf, type LoadedModel } from "./modelLoader";
import type { MaterialInfo, ModelInfo } from "./types";

/** Collects facts about a model for the library and for later phases. */
export function analyzeModel(model: LoadedModel): ModelInfo {
  const { scene, clips, missingFiles } = model;
  scene.updateMatrixWorld(true);
  const box = new Box3().setFromObject(scene, true);
  if (box.isEmpty()) box.set(box.min.set(0, 0, 0), box.max.set(0, 0, 0));

  const materials = new Map<string, MaterialInfo>();
  const textures = new Map<string, Texture>();
  const skeletons = new Map<string, { bones: string[] }>();
  const morphTargets: ModelInfo["morphTargets"] = [];
  let meshes = 0;
  let triangles = 0;
  let vertices = 0;

  scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const { geometry } = node;
    const vertexCount = geometry.getAttribute("position")?.count ?? 0;
    meshes += 1;
    vertices += vertexCount;
    triangles += Math.floor((geometry.index?.count ?? vertexCount) / 3);

    for (const material of materialsOf(node)) {
      const used = texturesOf(material);
      for (const [, texture] of used) textures.set(texture.uuid, texture);
      const color = (material as { color?: unknown }).color;
      materials.set(material.uuid, {
        name: material.name,
        type: material.type,
        color: color instanceof Color ? `#${color.getHexString()}` : null,
        textures: used.map(([slot]) => slot),
      });
    }

    if (node instanceof SkinnedMesh) {
      const { bones } = node.skeleton;
      // Several meshes of one character can share the same bones.
      skeletons.set(bones[0]?.uuid ?? node.uuid, {
        bones: bones.map((bone) => bone.name),
      });
    }

    const names = Object.keys(node.morphTargetDictionary ?? {});
    if (names.length > 0) morphTargets.push({ mesh: node.name, names });
  });

  return {
    bounds: { min: box.min.toArray(), max: box.max.toArray() },
    meshes,
    triangles,
    vertices,
    materials: [...materials.values()],
    textures: [...textures.values()].map((texture) => {
      const image = texture.image as { width?: number; height?: number } | null;
      return {
        name: texture.name,
        width: image?.width ?? 0,
        height: image?.height ?? 0,
      };
    }),
    clips: clips.map(({ name, duration, tracks }) => ({
      name,
      duration,
      tracks: tracks.length,
    })),
    skeletons: [...skeletons.values()],
    morphTargets,
    missingFiles,
  };
}

const FACE_NAME =
  /(eye|blink|brow|mouth|jaw|smile|frown|lip|cheek|nose|tongue|viseme|teeth|squint|happy|sad|angry|surprise|^(aa|ih|ou|ee|oh)$)/i;

/** Lists the morph targets that look like facial expressions. */
export function facialTargets({ morphTargets }: ModelInfo): string[] {
  const names = morphTargets.flatMap((target) => target.names);
  return [...new Set(names.filter((name) => FACE_NAME.test(name)))];
}

export function modelSize({ bounds: { min, max } }: ModelInfo) {
  return { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] };
}
