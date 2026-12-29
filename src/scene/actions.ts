import { Vector3 } from "three";
import type { AssetRecord, ModelInfo } from "../assets/types";
import { edit } from "../history/history";
import { activeIdOf, useEditor } from "../store/useEditorStore";
import { useLayout } from "../store/useLayoutStore";
import { usePlayback } from "../store/usePlaybackStore";
import { useScene } from "../store/useSceneStore";
import { useUi } from "../store/useUiStore";
import {
  createGroup,
  createModelObject,
  createPrimitive,
  defaultTransform,
} from "./factory";
import {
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
import { select, selectedIds } from "./selection";
import type {
  ClipSettings,
  EnvironmentSettings,
  Material,
  ObjectId,
  PrimitiveKind,
  SceneData,
  SceneObject,
  Transform,
  TransformKey,
  Vector,
} from "./types";

/*
 * Everything the user can do with the scene. These functions connect the pure
 * scene operations with locks, the selection, the history, and messages.
 */

export { select, selectedIds };

const MAX_POSITION = 10_000;
const MAX_SCALE = 1000;

export function activeId() {
  return activeIdOf(useEditor.getState());
}

/** Names one object, or counts them, for the history. */
function describe(ids: ObjectId[]) {
  const { objects } = useScene.getState();
  return ids.length === 1
    ? (objects[ids[0]]?.name ?? "object")
    : `${ids.length} objects`;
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

/** Models that are wider than this stay at the center, like environments. */
const LARGE_MODEL = 10;

/** Finds a free place near the point that the camera looks at. */
function freePosition(height: number, spacing = 1.7): Vector {
  const scene = useScene.getState();
  const { time } = usePlayback.getState();
  const [x, , z] = viewportRuntime.api?.getTarget() ?? [0, 0, 0];
  const taken = Object.keys(scene.objects).map((id) =>
    new Vector3().setFromMatrixPosition(worldMatrix(scene, id, time)),
  );

  for (let step = 0; step < 60; step += 1) {
    // Search on a spiral around the target.
    const angle = step * 2.4;
    const radius = spacing * 0.65 * Math.sqrt(step);
    const place: Vector = [
      Math.round((x + radius * Math.cos(angle)) * 2) / 2,
      height,
      Math.round((z + radius * Math.sin(angle)) * 2) / 2,
    ];
    const isFree = taken.every(
      (point) => Math.hypot(point.x - place[0], point.z - place[2]) > spacing,
    );
    if (isFree) return place;
  }
  return [x, height, z];
}

function addObject(object: SceneObject, height: number) {
  object.transform = { ...defaultTransform, position: freePosition(height) };
  const next = insertObject(useScene.getState(), object);
  edit(`Add ${next.objects[object.id].name}`, next, { selection: [object.id] });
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

/**
 * Puts a library asset on the ground, at a given place or at a free one. The
 * size of the model is not changed.
 */
export function addAsset(asset: AssetRecord, place?: Vector) {
  const object = createModelObject(asset);
  const { min, max } = asset.model.bounds;
  const width = Math.max(max[0] - min[0], max[2] - min[2]);
  const isLarge = width > LARGE_MODEL || asset.category === "environments";
  const [x, y, z] =
    place ?? (isLarge ? [0, 0, 0] : freePosition(0, Math.max(1.7, width)));

  // Some files keep their model far away from the center. Bring it back.
  const offset = (axis: 0 | 2) =>
    min[axis] > 0 || max[axis] < 0 ? (min[axis] + max[axis]) / 2 : 0;
  // An environment has its own ground level.
  const lowest = isLarge ? 0 : min[1];
  object.transform = {
    ...defaultTransform,
    position: limitVector(
      // Whole millimeters, so small errors in a file do not show.
      [x - offset(0), y - Math.round(lowest * 1000) / 1000 + 0, z - offset(2)],
      -MAX_POSITION,
      MAX_POSITION,
    ),
  };
  const next = insertObject(useScene.getState(), object);
  edit(`Add ${next.objects[object.id].name}`, next, { selection: [object.id] });
}

const FIT_SIZE = 2;

/** Scales a model so that its longest side is 2 meters. The file stays as is. */
export function fitModelSize(id: ObjectId, { bounds }: ModelInfo) {
  const { objects } = useScene.getState();
  const object = objects[id];
  const longest = Math.max(
    ...bounds.max.map((value, axis) => value - bounds.min[axis]),
  );
  if (!object || !(longest > 0)) return;
  const size = limit(FIT_SIZE / longest, MIN_SCALE, MAX_SCALE);
  const [x, y, z] = object.transform.position;
  // Keep the lowest point at the same height.
  const change = bounds.min[1] * (object.transform.scale[1] - size);
  setTransforms(
    new Map([
      [
        id,
        {
          ...object.transform,
          position: [x, y + change, z],
          scale: [size, size, size],
        },
      ],
    ]),
    `Fit size of ${describe([id])}`,
  );
}

/** Changes which clip a model plays. Null shows the model without a clip. */
export function setAnimation(id: ObjectId, animation: ClipSettings | null) {
  const scene = useScene.getState();
  if (!scene.objects[id] || isLocked(scene, id)) return;
  edit(
    `Change animation of ${describe([id])}`,
    patchObject(scene, id, { animation }),
    { mergeKey: `${id}.animation` },
  );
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
  edit(`Duplicate ${describe(selectedIds())}`, next, { selection: newIds });
}

export function deleteSelection() {
  const scene = useScene.getState();
  const ids = topLevelOf(scene, selectedIds());
  const canDelete = (id: ObjectId) =>
    !isLocked(scene, id) &&
    subtreeOf(scene, id).every((object) => !object.locked);

  const removable = ids.filter(canDelete);
  const kept = ids.filter((id) => !canDelete(id));
  edit(`Delete ${describe(removable)}`, removeObjects(scene, removable), {
    selection: kept,
  });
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
    edit(
      `Rename ${scene.objects[id].name} to ${text}`,
      patchObject(scene, id, { name: text }),
    );
  }
}

/* Visibility and locking */

export function setVisible(ids: ObjectId[], visible: boolean) {
  let next = useScene.getState();
  for (const id of ids) next = patchObject(next, id, { visible });
  edit(`${visible ? "Show" : "Hide"} ${describe(ids)}`, next);
}

export function setLocked(ids: ObjectId[], locked: boolean) {
  let next = useScene.getState();
  for (const id of ids) next = patchObject(next, id, { locked });
  edit(`${locked ? "Lock" : "Unlock"} ${describe(ids)}`, next);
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
  const isReorder = movable.every(
    (id) => scene.objects[id].parentId === parentId,
  );
  const place = parentId
    ? `into ${scene.objects[parentId].name}`
    : "to top level";
  edit(
    isReorder
      ? `Reorder ${describe(movable)}`
      : `Move ${describe(movable)} ${place}`,
    moveObjects(scene, movable, parentId, time, beforeId),
    { selection: selectedIds() },
  );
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
  const ids = editableIds();
  const { data, groupId } = groupObjects(
    useScene.getState(),
    ids,
    usePlayback.getState().time,
  );
  if (!groupId) return;
  edit(`Group ${describe(ids)}`, data, { selection: [groupId] });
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

const transformVerbs: Record<TransformKey, string> = {
  position: "Move",
  rotation: "Rotate",
  scale: "Scale",
};

/** The history text for a transform, such as "Rotate Cube". */
export function describeTransform(key: TransformKey, ids = selectedIds()) {
  return `${transformVerbs[key]} ${describe(ids)}`;
}

/** Changes transforms from the inspector or from the gizmo. */
export function setTransforms(
  transforms: Map<ObjectId, Transform>,
  label = `Transform ${describe([...transforms.keys()])}`,
  mergeKey?: string,
) {
  let next: SceneData = useScene.getState();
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
  edit(label, next, { mergeKey });
}

export function setTransformValue(
  id: ObjectId,
  key: TransformKey,
  vector: Vector,
) {
  const object = useScene.getState().objects[id];
  if (!object) return;
  setTransforms(
    new Map([[id, { ...object.transform, [key]: vector }]]),
    describeTransform(key, [id]),
    `${id}.${key}`,
  );
}

/** Resets one transform value of the selection, or all of them. */
export function resetTransforms(key?: TransformKey) {
  const { objects } = useScene.getState();
  const ids = selectedIds();
  setTransforms(
    new Map(
      ids.map((id) => [
        id,
        key
          ? { ...objects[id].transform, [key]: defaultTransform[key] }
          : defaultTransform,
      ]),
    ),
    `Reset ${key ?? "transform"} of ${describe(ids)}`,
  );
}

export function setMaterial(id: ObjectId, patch: Partial<Material>) {
  const scene = useScene.getState();
  const material = scene.objects[id]?.material;
  if (!material || isLocked(scene, id)) return;
  const keys = Object.keys(patch).join(" and ");
  edit(
    `Change ${keys} of ${describe([id])}`,
    patchObject(scene, id, { material: { ...material, ...patch } }),
    { mergeKey: `${id}.${keys}` },
  );
}

export function setEnvironment(patch: Partial<EnvironmentSettings>) {
  const scene = useScene.getState();
  const keys = Object.keys(patch).join(" and ");
  edit(
    `Change ${keys}`,
    { ...scene, environment: { ...scene.environment, ...patch } },
    { mergeKey: `environment.${keys}` },
  );
}
