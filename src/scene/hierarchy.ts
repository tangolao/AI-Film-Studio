import { targetIds } from "../cinema/changes";
import type { ObjectId, SceneData, SceneObject } from "./types";

/** Returns the parents of an object, from the closest to the top. */
export function ancestorsOf(data: SceneData, id: ObjectId): SceneObject[] {
  const result: SceneObject[] = [];
  let parentId = data.objects[id]?.parentId ?? null;
  while (parentId) {
    const parent = data.objects[parentId];
    if (!parent) break;
    result.push(parent);
    parentId = parent.parentId;
  }
  return result;
}

/** Returns the object and everything below it, parents first. */
export function subtreeOf(data: SceneData, id: ObjectId): SceneObject[] {
  const object = data.objects[id];
  if (!object) return [];
  return [object, ...object.childIds.flatMap((child) => subtreeOf(data, child))];
}

/** Removes objects whose parent is also in the list. */
export function topLevelOf(data: SceneData, ids: ObjectId[]): ObjectId[] {
  const list = new Set(ids);
  return ids.filter(
    (id) =>
      data.objects[id] &&
      !ancestorsOf(data, id).some((parent) => list.has(parent.id)),
  );
}

/** An object inside a hidden parent is also hidden. */
export function isVisible(data: SceneData, id: ObjectId): boolean {
  const object = data.objects[id];
  return (
    !!object?.visible &&
    ancestorsOf(data, id).every((parent) => parent.visible)
  );
}

/** An object inside a locked parent is also locked. */
export function isLocked(data: SceneData, id: ObjectId): boolean {
  const object = data.objects[id];
  return (
    !!object?.locked || ancestorsOf(data, id).some((parent) => parent.locked)
  );
}

/** An object cannot move into itself or into one of its own children. */
export function canSetParent(
  data: SceneData,
  id: ObjectId,
  parentId: ObjectId | null,
): boolean {
  if (!data.objects[id]) return false;
  if (parentId === null) return true;
  if (!data.objects[parentId] || parentId === id) return false;
  const parents = [data.objects[parentId], ...ancestorsOf(data, parentId)];
  if (parents.some((parent) => parent.id === id)) return false;
  // A camera cannot look at something that moves together with it.
  const inside = new Set(subtreeOf(data, id).map((object) => object.id));
  return !parents.some(
    ({ camera }) =>
      camera && targetIds(camera).some((target) => inside.has(target)),
  );
}

export type TreeRow = { object: SceneObject; level: number };

/**
 * Lists the rows of the outliner from top to bottom. A search shows matching
 * objects together with their parents.
 */
export function visibleRows(
  data: SceneData,
  closedIds: ObjectId[],
  search: string,
): TreeRow[] {
  const query = search.trim().toLowerCase();
  const matches = (object: SceneObject): boolean =>
    object.name.toLowerCase().includes(query) ||
    object.childIds.some((id) => matches(data.objects[id]));

  function walk(ids: ObjectId[], level: number): TreeRow[] {
    return ids.flatMap((id) => {
      const object = data.objects[id];
      if (query && !matches(object)) return [];
      const isOpen = query !== "" || !closedIds.includes(id);
      return [
        { object, level },
        ...(isOpen ? walk(object.childIds, level + 1) : []),
      ];
    });
  }

  return walk(data.rootIds, 1);
}
