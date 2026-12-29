import type { ModelAsset } from "../assets/types";
import { assignStyle } from "../materials/changes";
import { blankStyle, originalStyle } from "../materials/style";
import type { MaterialValues } from "../materials/types";
import { createPrimitive } from "../scene/factory";
import { insertObject, patchObject } from "../scene/operations";
import type { ObjectId, SceneData } from "../scene/types";

/* Materials for the ready scenes. */

/** Changes one material of a model. The model file stays as it is. */
export function paintMaterial(
  scene: SceneData,
  objectId: ObjectId,
  asset: ModelAsset,
  materialName: string,
  values: Partial<MaterialValues>,
  name: string,
): SceneData {
  const slot = asset.model.materials.findIndex(
    (material) => material.name === materialName,
  );
  if (slot === -1) return scene;
  return assignStyle(
    scene,
    { objectId, part: `material:${slot}` },
    { ...originalStyle, values },
    name,
  );
}

/** Makes one material of a model invisible. */
export function hideMaterial(
  scene: SceneData,
  objectId: ObjectId,
  asset: ModelAsset,
  materialName: string,
): SceneData {
  return paintMaterial(
    scene,
    objectId,
    asset,
    materialName,
    { opacity: 0, transparent: true },
    `Hidden ${materialName}`,
  );
}

/** Adds a large plain floor, so a studio has a place for the shadows. */
export function withStudioFloor(scene: SceneData): SceneData {
  const floor = createPrimitive("plane");
  floor.name = "Studio floor";
  floor.transform = {
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [8, 1, 8],
  };
  const style = blankStyle("standard");
  return assignStyle(
    patchObject(insertObject(scene, floor), floor.id, { castShadow: false }),
    { objectId: floor.id, part: "all" },
    {
      ...style,
      values: { ...style.values, color: "#6d7077", roughness: 0.9 },
    },
    "Studio floor",
  );
}
