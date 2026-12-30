import { Matrix4, Vector3 } from "three";
import { releaseReferences } from "../cinema/changes";
import type { CameraData } from "../cinema/types";
import {
  changeMotionPoses,
  copyTracks,
  releaseTracks,
} from "../sequence/objects";
import { createGroup, createId, uniqueName } from "./factory";
import { canSetParent, subtreeOf, topLevelOf } from "./hierarchy";
import { transformUnderParent, worldMatrix } from "./matrices";
import type { ObjectMaterials } from "../materials/types";
import type { ObjectId, SceneData, SceneObject } from "./types";

/*
 * Pure functions that change a scene. Each one returns a new scene and never
 * edits the old one. Undo can later keep the old scenes in a list.
 */

function siblingsOf(data: SceneData, parentId: ObjectId | null): ObjectId[] {
  return parentId ? data.objects[parentId].childIds : data.rootIds;
}

function withSiblings(
  data: SceneData,
  parentId: ObjectId | null,
  ids: ObjectId[],
): SceneData {
  return parentId
    ? patchObject(data, parentId, { childIds: ids })
    : { ...data, rootIds: ids };
}

export function patchObject(
  data: SceneData,
  id: ObjectId,
  patch: Partial<SceneObject>,
): SceneData {
  const object = data.objects[id];
  if (!object) return data;
  return {
    ...data,
    objects: { ...data.objects, [id]: { ...object, ...patch } },
  };
}

/** Adds an object without children to the end of the scene or a parent. */
export function insertObject(
  data: SceneData,
  object: SceneObject,
  parentId: ObjectId | null = null,
): SceneData {
  const added: SceneData = {
    ...data,
    objects: {
      ...data.objects,
      [object.id]: {
        ...object,
        name: uniqueName(data, object.name),
        parentId,
      },
    },
  };
  return withSiblings(added, parentId, [
    ...siblingsOf(data, parentId),
    object.id,
  ]);
}

/** Forgets materials that no object uses any more. Undo brings them back. */
export function removeUnusedMaterials(data: SceneData): SceneData {
  const used = new Set(
    Object.values(data.objects).flatMap((item) => Object.values(item.materials)),
  );
  const entries = Object.entries(data.materials);
  const kept = entries.filter(([id]) => used.has(id));
  return kept.length === entries.length
    ? data
    : { ...data, materials: Object.fromEntries(kept) };
}

/** Copies the own materials of an object. Shared materials stay shared. */
function copyMaterials(data: SceneData, { materials }: SceneObject) {
  const added: SceneData["materials"] = {};
  const copied = Object.entries(materials).map(([part, id = ""]) => {
    const material = data.materials[id];
    if (!material || material.shared) return [part, id];
    const copy = { ...material, id: createId() };
    added[copy.id] = copy;
    return [part, copy.id];
  });
  return { added, materials: Object.fromEntries(copied) as ObjectMaterials };
}

/** Removes objects together with everything inside them. */
export function removeObjects(data: SceneData, ids: ObjectId[]): SceneData {
  let next = data;
  for (const id of topLevelOf(data, ids)) {
    const { parentId } = next.objects[id];
    const siblings = siblingsOf(next, parentId).filter((item) => item !== id);
    next = withSiblings(next, parentId, siblings);

    const objects = { ...next.objects };
    for (const object of subtreeOf(data, id)) delete objects[object.id];
    next = { ...next, objects };
  }
  return releaseTracks(releaseReferences(data, removeUnusedMaterials(next)));
}

/** Lets the copy of a camera look at the copy of its target. */
function copyTargets(
  camera: CameraData | null,
  copies: Map<ObjectId, ObjectId>,
): CameraData | null {
  if (!camera) return null;
  const { target, focus } = camera;
  const copyOf = (id: ObjectId) => copies.get(id) ?? id;
  return {
    ...structuredClone(camera),
    target:
      target.type === "object"
        ? { ...target, objectId: copyOf(target.objectId) }
        : target,
    focus:
      focus.mode === "object"
        ? { ...focus, objectId: copyOf(focus.objectId) }
        : focus,
  };
}

/** Copies objects with their children and puts each copy after its source. */
export function duplicateObjects(
  data: SceneData,
  ids: ObjectId[],
): { data: SceneData; newIds: ObjectId[] } {
  let next = data;
  const newIds: ObjectId[] = [];

  const top = topLevelOf(data, ids);
  const copies = new Map(
    top.flatMap((id) =>
      subtreeOf(data, id).map((source) => [source.id, createId()] as const),
    ),
  );

  for (const id of top) {
    const sources = subtreeOf(data, id);
    const copyOf = (sourceId: ObjectId) => copies.get(sourceId) as ObjectId;

    for (const source of sources) {
      const isTop = source.id === id;
      const { added, materials } = copyMaterials(data, source);
      const copy: SceneObject = {
        ...structuredClone(source),
        id: copyOf(source.id),
        materials,
        camera: copyTargets(source.camera, copies),
        name: uniqueName(next, source.name),
        // An unlocked copy is ready to edit.
        locked: isTop ? false : source.locked,
        parentId: isTop
          ? source.parentId
          : copyOf(source.parentId as ObjectId),
        childIds: source.childIds.map(copyOf),
      };
      next = {
        ...next,
        objects: { ...next.objects, [copy.id]: copy },
        materials: { ...next.materials, ...added },
      };
    }

    const { parentId } = data.objects[id];
    const siblings = [...siblingsOf(next, parentId)];
    siblings.splice(siblings.indexOf(id) + 1, 0, copyOf(id));
    next = withSiblings(next, parentId, siblings);
    newIds.push(copyOf(id));
  }

  return { data: copyTracks(next, copies), newIds };
}

/**
 * Moves objects to a parent, or to the top level when the parent is null. The
 * objects stay in the same place in the world. Invalid moves are ignored.
 * The new position is before `beforeId`, or at the end.
 */
export function moveObjects(
  data: SceneData,
  ids: ObjectId[],
  parentId: ObjectId | null,
  time: number,
  beforeId: ObjectId | null = null,
): SceneData {
  let next = data;
  for (const id of topLevelOf(data, ids)) {
    if (!canSetParent(next, id, parentId) || beforeId === id) continue;

    const object = next.objects[id];
    const transform =
      object.parentId === parentId
        ? object.transform
        : transformUnderParent(next, id, parentId, time);
    // The movements in the timeline also use the space of the parent.
    const current = next;
    const sequence =
      object.parentId === parentId
        ? next.sequence
        : changeMotionPoses(next.sequence, id, (pose) => {
            const { position, rotation } = transformUnderParent(
              current,
              id,
              parentId,
              time,
              { ...pose, scale: object.transform.scale },
            );
            return { position, rotation };
          });

    next = withSiblings(
      next,
      object.parentId,
      siblingsOf(next, object.parentId).filter((item) => item !== id),
    );
    const siblings = [...siblingsOf(next, parentId)];
    const index = beforeId ? siblings.indexOf(beforeId) : -1;
    siblings.splice(index < 0 ? siblings.length : index, 0, id);
    next = withSiblings(next, parentId, siblings);
    next = { ...patchObject(next, id, { parentId, transform }), sequence };
  }
  return next;
}

/** Puts objects in a new group at the center of the objects. */
export function groupObjects(
  data: SceneData,
  ids: ObjectId[],
  time: number,
): { data: SceneData; groupId: ObjectId | null } {
  const members = topLevelOf(data, ids);
  if (members.length === 0) return { data, groupId: null };

  const parents = new Set(members.map((id) => data.objects[id].parentId));
  const parentId = parents.size === 1 ? [...parents][0] : null;

  const center = new Vector3();
  for (const id of members) {
    center.add(new Vector3().setFromMatrixPosition(worldMatrix(data, id, time)));
  }
  center.divideScalar(members.length);
  const toParent = new Matrix4()
    .copy(worldMatrix(data, parentId, time))
    .invert();

  const group = createGroup();
  group.transform = {
    ...group.transform,
    position: center.applyMatrix4(toParent).toArray(),
  };

  // Put the group where its first member was in the list.
  let next = insertObject(data, group, parentId);
  next = moveObjects(next, [group.id], parentId, time, members[0]);
  next = moveObjects(next, members, group.id, time);
  return { data: next, groupId: group.id };
}
