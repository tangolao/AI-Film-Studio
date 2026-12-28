import { Vector3 } from "three";
import { activeIdOf, useEditor } from "../store/useEditorStore";
import { useLayout } from "../store/useLayoutStore";
import { usePlayback } from "../store/usePlaybackStore";
import { useScene } from "../store/useSceneStore";
import { useUi } from "../store/useUiStore";
import { createGroup, createPrimitive, defaultTransform } from "./factory";
import {
  ancestorsOf,
  canSetParent,
  isLocked,
  subtreeOf,
  topLevelOf,
} from "./hierarchy";
import { MIN_SCALE, worldMatrix } from "./matrices";
import {
  duplicateObjects,
  groupObjects,
  insertObject,
  moveObjects,
  patchObject,
  removeObjects,
} from "./operations";
import { viewportRuntime } from "./runtime";
import type {
  EnvironmentSettings,
  Material,
  ObjectId,
  PrimitiveKind,
  SceneObject,
  Transform,
  TransformKey,
  Vector,
} from "./types";

/*
 * Everything the user can do with the scene. These functions connect the pure
 * scene operations with locks, the selection, and messages.
 */

const MAX_POSITION = 10_000;
const MAX_SCALE = 1000;

export function selectedIds() {
  return useEditor.getState().selectedIds;
}

export function activeId() {
  return activeIdOf(useEditor.getState());
}

/** Selected objects that the user can edit. */
function editableIds() {
  const scene = useScene.getState();
  return selectedIds().filter((id) => !isLocked(scene, id));
}

export function canEditSelection() {
  return editableIds().length > 0;
}

/* Selection */

export function select(ids: ObjectId[]) {
  const scene = useScene.getState();
  const { closedIds, update } = useEditor.getState();

  // Open the parents so the selection is visible in the outliner.
  const parents = new Set(
    ids.flatMap((id) => ancestorsOf(scene, id).map((parent) => parent.id)),
  );
  update({
    selectedIds: ids,
    renamingId: null,
    closedIds: closedIds.some((id) => parents.has(id))
      ? closedIds.filter((id) => !parents.has(id))
      : closedIds,
  });
}

/** Adds an object to the selection, or removes it. */
export function toggleSelect(id: ObjectId) {
  const others = selectedIds().filter((item) => item !== id);
  select(others.length < selectedIds().length ? others : [...others, id]);
}

export function selectAll() {
  const scene = useScene.getState();
  select(
    scene.rootIds.flatMap((id) => subtreeOf(scene, id).map((item) => item.id)),
  );
}

/* Creation */

/** Finds a free place near the point that the camera looks at. */
function freePosition(height: number): Vector {
  const scene = useScene.getState();
  const { time } = usePlayback.getState();
  const [x, , z] = viewportRuntime.api?.getTarget() ?? [0, 0, 0];
  const taken = Object.keys(scene.objects).map((id) =>
    new Vector3().setFromMatrixPosition(worldMatrix(scene, id, time)),
  );

  for (let step = 0; step < 60; step += 1) {
    // Search on a spiral around the target.
    const angle = step * 2.4;
    const radius = 1.1 * Math.sqrt(step);
    const place: Vector = [
      Math.round((x + radius * Math.cos(angle)) * 2) / 2,
      height,
      Math.round((z + radius * Math.sin(angle)) * 2) / 2,
    ];
    const isFree = taken.every(
      (point) => Math.hypot(point.x - place[0], point.z - place[2]) > 1.7,
    );
    if (isFree) return place;
  }
  return [x, height, z];
}

function addObject(object: SceneObject, height: number) {
  object.transform = { ...defaultTransform, position: freePosition(height) };
  useScene.setState(insertObject(useScene.getState(), object));
  select([object.id]);
}

// These heights put each shape on the ground.
const restHeights: Record<PrimitiveKind, number> = {
  cube: 0.5,
  sphere: 0.5,
  cylinder: 0.5,
  cone: 0.5,
  plane: 0.01,
  torus: 0.18,
};

export function addPrimitive(kind: PrimitiveKind) {
  addObject(createPrimitive(kind), restHeights[kind]);
}

export function addGroup() {
  addObject(createGroup(), 0);
}

export function duplicateSelection() {
  const { data, newIds } = duplicateObjects(useScene.getState(), selectedIds());
  let next = data;
  for (const id of newIds) {
    // Move the copy so that it does not cover the original.
    const { transform } = next.objects[id];
    const [x, y, z] = transform.position;
    next = patchObject(next, id, {
      transform: { ...transform, position: [x + 1, y, z] },
    });
  }
  useScene.setState(next);
  select(newIds);
}

export function deleteSelection() {
  const scene = useScene.getState();
  const ids = topLevelOf(scene, selectedIds());
  const canDelete = (id: ObjectId) =>
    !isLocked(scene, id) &&
    subtreeOf(scene, id).every((object) => !object.locked);

  const removable = ids.filter(canDelete);
  const kept = ids.filter((id) => !canDelete(id));
  useScene.setState(removeObjects(scene, removable));
  select(kept);
  if (kept.length > 0) {
    useUi
      .getState()
      .notify(
        `Unlock ${scene.objects[kept[0]].name} and its contents to delete it.`,
      );
  }
}

/* Names */

export function startRename(id = activeId()) {
  if (!id || isLocked(useScene.getState(), id)) return;
  const layout = useLayout.getState();
  layout.setSceneTab("objects");
  if (layout.collapsed.scene) layout.toggle("scene");
  select(selectedIds().includes(id) ? selectedIds() : [id]);
  useEditor.getState().update({ renamingId: id });
}

export function renameObject(id: ObjectId, name: string) {
  const scene = useScene.getState();
  const text = name.trim();
  if (text && !isLocked(scene, id)) {
    useScene.setState(patchObject(scene, id, { name: text }));
  }
}

/* Visibility and locking */

export function setVisible(ids: ObjectId[], visible: boolean) {
  let next = useScene.getState();
  for (const id of ids) next = patchObject(next, id, { visible });
  useScene.setState(next);
}

export function setLocked(ids: ObjectId[], locked: boolean) {
  let next = useScene.getState();
  for (const id of ids) next = patchObject(next, id, { locked });
  useScene.setState(next);
}

export function activeObject(): SceneObject | undefined {
  const id = activeId();
  return id ? useScene.getState().objects[id] : undefined;
}

export function toggleSelectionVisible() {
  setVisible(selectedIds(), !activeObject()?.visible);
}

export function toggleSelectionLocked() {
  setLocked(selectedIds(), !activeObject()?.locked);
}

/* Hierarchy */

/** Moves objects in the tree. Returns false when nothing can move. */
export function reparent(
  ids: ObjectId[],
  parentId: ObjectId | null,
  beforeId: ObjectId | null = null,
) {
  const scene = useScene.getState();
  const movable = ids.filter(
    (id) => !isLocked(scene, id) && canSetParent(scene, id, parentId),
  );
  if (movable.length === 0) return false;
  if (parentId && isLocked(scene, parentId)) return false;

  const { time } = usePlayback.getState();
  useScene.setState(moveObjects(scene, movable, parentId, time, beforeId));
  select(selectedIds());
  return true;
}

export function canParentToActive() {
  const scene = useScene.getState();
  const parentId = activeId();
  if (!parentId || isLocked(scene, parentId)) return false;
  return editableIds().some(
    (id) =>
      canSetParent(scene, id, parentId) &&
      scene.objects[id].parentId !== parentId,
  );
}

/** Puts the other selected objects inside the object selected last. */
export function parentToActive() {
  const parentId = activeId();
  reparent(
    selectedIds().filter((id) => id !== parentId),
    parentId,
  );
}

export function canUnparent() {
  const { objects } = useScene.getState();
  return editableIds().some((id) => objects[id].parentId !== null);
}

export function unparentSelection() {
  reparent(selectedIds(), null);
}

export function groupSelection() {
  const { data, groupId } = groupObjects(
    useScene.getState(),
    editableIds(),
    usePlayback.getState().time,
  );
  if (!groupId) return;
  useScene.setState(data);
  select([groupId]);
}

/* Properties */

function limit(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function limitVector(vector: Vector, min: number, max: number): Vector {
  const [x, y, z] = vector;
  return [limit(x, min, max), limit(y, min, max), limit(z, min, max)];
}

function isFiniteTransform({ position, rotation, scale }: Transform) {
  return [...position, ...rotation, ...scale].every(Number.isFinite);
}

/** Saves transforms from the inspector or from the gizmo. */
export function setTransforms(transforms: Map<ObjectId, Transform>) {
  let next = useScene.getState();
  for (const [id, transform] of transforms) {
    if (isLocked(next, id) || !isFiniteTransform(transform)) continue;
    next = patchObject(next, id, {
      transform: {
        position: limitVector(transform.position, -MAX_POSITION, MAX_POSITION),
        rotation: transform.rotation,
        scale: limitVector(transform.scale, MIN_SCALE, MAX_SCALE),
      },
    });
  }
  useScene.setState(next);
}

export function setTransformValue(
  id: ObjectId,
  key: TransformKey,
  vector: Vector,
) {
  const object = useScene.getState().objects[id];
  if (!object) return;
  setTransforms(new Map([[id, { ...object.transform, [key]: vector }]]));
}

/** Resets one transform value of the selection, or all of them. */
export function resetTransforms(key?: TransformKey) {
  const { objects } = useScene.getState();
  setTransforms(
    new Map(
      selectedIds().map((id) => [
        id,
        key
          ? { ...objects[id].transform, [key]: defaultTransform[key] }
          : defaultTransform,
      ]),
    ),
  );
}

export function setMaterial(id: ObjectId, patch: Partial<Material>) {
  const scene = useScene.getState();
  const material = scene.objects[id]?.material;
  if (!material || isLocked(scene, id)) return;
  useScene.setState(
    patchObject(scene, id, { material: { ...material, ...patch } }),
  );
}

export function setEnvironment(patch: Partial<EnvironmentSettings>) {
  const { environment } = useScene.getState();
  useScene.setState({ environment: { ...environment, ...patch } });
}
