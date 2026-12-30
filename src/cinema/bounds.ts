import { Box3, Matrix4, Vector3 } from "three";
import { worldMatrix } from "../scene/matrices";
import type { ObjectId, SceneData, SceneObject } from "../scene/types";
import type { ModelInfo } from "../assets/types";
import { visibleAt } from "../sequence/evaluate";

/*
 * The size of objects from the scene data alone. Animations are not in here, so
 * a raised arm can be outside of the box.
 */

export type FindBounds = (assetId: string) => ModelInfo["bounds"] | null;

const flat = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 0, 1));
const unit = new Box3(new Vector3(-0.5, -0.5, -0.5), new Vector3(0.5, 0.5, 0.5));
const ring = new Box3(
  new Vector3(-0.68, -0.18, -0.68),
  new Vector3(0.68, 0.18, 0.68),
);
const skimmer = new Box3(new Vector3(-1.2, -0.5, -1.9), new Vector3(1.2, 0.8, 1.9));

function ownBox(object: SceneObject, findBounds: FindBounds): Box3 | null {
  const { geometry, asset } = object;
  if (geometry === "plane") return flat;
  if (geometry === "torus") return ring;
  if (geometry) return unit;
  if (asset?.source === "builtin") return skimmer;
  const bounds = asset ? findBounds(asset.id) : null;
  return bounds
    ? new Box3(new Vector3(...bounds.min), new Vector3(...bounds.max))
    : null;
}

/** The box around an object and its children, in the space of `toSpace`. */
function boxIn(
  scene: SceneData,
  id: ObjectId,
  time: number,
  findBounds: FindBounds,
  toSpace: Matrix4,
): Box3 {
  const result = new Box3();
  const visit = (objectId: ObjectId) => {
    const object = scene.objects[objectId];
    const box = ownBox(object, findBounds);
    if (box && visibleAt(scene, objectId, time)) {
      const matrix = toSpace
        .clone()
        .multiply(worldMatrix(scene, objectId, time));
      result.union(box.clone().applyMatrix4(matrix));
    }
    object.childIds.forEach(visit);
  };
  if (scene.objects[id]) visit(id);
  return result;
}

export function worldBox(
  scene: SceneData,
  id: ObjectId,
  time: number,
  findBounds: FindBounds,
) {
  return boxIn(scene, id, time, findBounds, new Matrix4());
}

/** The middle of an object in its own space, as an offset for targets. */
export function centerOffset(
  scene: SceneData,
  id: ObjectId,
  time: number,
  findBounds: FindBounds,
): [number, number, number] {
  const box = boxIn(
    scene,
    id,
    time,
    findBounds,
    worldMatrix(scene, id, time).invert(),
  );
  return box.isEmpty() ? [0, 0, 0] : box.getCenter(new Vector3()).toArray();
}
