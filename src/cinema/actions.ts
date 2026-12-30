import { Quaternion, Vector3 } from "three";
import { edit } from "../history/history";
import { createCamera, createId } from "../scene/factory";
import { isLocked, topLevelOf } from "../scene/hierarchy";
import { worldMatrix } from "../scene/matrices";
import {
  duplicateObjects,
  insertObject,
  patchObject,
  removeObjects,
} from "../scene/operations";
import { viewportRuntime } from "../scene/runtime";
import { selectedIds } from "../scene/selection";
import type { ObjectId, SceneData, Vector } from "../scene/types";
import { findAsset } from "../store/useAssetStore";
import { useEditor } from "../store/useEditorStore";
import { usePlayback } from "../store/usePlaybackStore";
import { useScene } from "../store/useSceneStore";
import { currentDuration } from "../store/useTimelineStore";
import { useUi } from "../store/useUiStore";
import { shotIndexAt, shotStart } from "../timeline/timeline";
import { showShotView } from "../utils/playback";
import { centerOffset, worldBox } from "./bounds";
import {
  camerasOf,
  canTarget,
  poseToViewpoint,
  shotsOfCamera,
  transformForPose,
} from "./changes";
import { cameraPose, lookRotation, VIEWPOINT_FOV } from "./evaluate";
import { focalLengthFor } from "./lens";
import { getShotPreset, type ShotPresetId, type Subject } from "./shotPresets";
import type {
  CameraData,
  CameraMove,
  MoveType,
  Shot,
  ShotTransition,
} from "./types";
import {
  createCameraData,
  defaultCamera,
  moveInfo,
  shotLimits,
  staticMove,
} from "./values";

/* Everything the user can do with cinematic cameras and shots. */

const notify = (text: string) => useUi.getState().notify(text);
const now = () => usePlayback.getState().time;
const film = () => useScene.getState().film;

/** The size of a model in the library, or in the open project. */
function findBounds(assetId: string) {
  const asset = findAsset(assetId);
  return asset?.type === "model" ? asset.model.bounds : null;
}

/* Which camera */

export function selectedCameraId(): ObjectId | null {
  const { objects } = useScene.getState();
  return selectedIds().findLast((id) => objects[id]?.camera) ?? null;
}

/** The camera that a command works with: the selected one or the main one. */
export function currentCameraId(): ObjectId | null {
  return selectedCameraId() ?? film().activeCameraId;
}

/** The camera that the 3D view looks through now. */
export function viewedCameraId(): ObjectId | null {
  const { view, viewCameraId } = useEditor.getState();
  if (view !== "camera") return null;
  if (viewCameraId) return viewCameraId;
  const { shots } = film();
  return shots[shotIndexAt(shots, now())].cameraId;
}

/* Views */

export function viewThrough(id: ObjectId | null) {
  useEditor.getState().update({ view: "camera", viewCameraId: id });
}

export function viewThroughCurrent() {
  const { view, update } = useEditor.getState();
  const id = currentCameraId();
  // The same key goes back to the editor view.
  if (view === "camera") update({ view: "perspective" });
  else if (id) viewThrough(id);
}

export function setActiveCamera(id: ObjectId) {
  const scene = useScene.getState();
  if (!scene.objects[id]?.camera) return;
  edit(`Make ${scene.objects[id].name} the main camera`, {
    ...scene,
    film: { ...scene.film, activeCameraId: id },
  });
}

/* Creating */

/** Adds a camera and makes it the main camera when there is none. */
function insertCamera(
  scene: SceneData,
  camera: CameraData,
  position: Vector3,
  quaternion: Quaternion,
  name?: string,
) {
  const object = createCamera(camera, name);
  let next = insertObject(scene, object);
  next = patchObject(next, object.id, {
    transform: transformForPose(next, object.id, now(), position, quaternion),
  });
  if (!next.film.activeCameraId) {
    next = { ...next, film: { ...next.film, activeCameraId: object.id } };
  }
  return { scene: next, id: object.id };
}

/** New cameras use the picture shape of the main camera. */
function startData(values: Partial<CameraData> = {}) {
  const { objects, film: settings } = useScene.getState();
  const main = settings.activeCameraId
    ? objects[settings.activeCameraId]?.camera
    : null;
  const { aspect, sensor } = main ?? defaultCamera;
  return createCameraData({ aspect, sensor, ...values });
}

/** Creates a camera that shows what the editor shows. */
export function addCameraFromView() {
  const viewed = viewedCameraId();
  if (viewed) {
    // The view already shows a camera, so its copy has the same picture.
    duplicateCamera(viewed);
    return selectedCameraId();
  }
  const view = viewportRuntime.api?.getCamera() ?? {
    position: [5, 3, 7] as Vector,
    target: [0, 1, 0] as Vector,
  };
  const [position, target] = [
    new Vector3(...view.position),
    new Vector3(...view.target),
  ];
  const data = startData();
  // The whole number keeps the lens readable. The picture stays almost equal.
  data.focalLength = Math.round(focalLengthFor(VIEWPOINT_FOV, data));
  data.focusDistance = position.distanceTo(target);
  const { scene, id } = insertCamera(
    useScene.getState(),
    data,
    position,
    lookRotation(position, target),
  );
  edit(`Add ${scene.objects[id].name}`, scene, { selection: [id] });
  useEditor.getState().update({ inspectorTab: "object" });
  return id;
}

export function duplicateCamera(id: ObjectId) {
  const scene = useScene.getState();
  if (!scene.objects[id]) return;
  const { data, newIds } = duplicateObjects(scene, [id]);
  edit(`Duplicate ${scene.objects[id].name}`, data, { selection: newIds });
}

/**
 * Deletes objects. When shots use one of the cameras, the user first chooses
 * what these shots show instead.
 */
export async function deleteWithCameras(ids: ObjectId[]): Promise<void> {
  const scene = useScene.getState();
  const top = topLevelOf(scene, ids);
  if (top.length === 0) return;
  const gone = removeObjects(scene, top);
  const lost = camerasOf(scene).filter((id) => !gone.objects[id]);
  const used = lost.filter((id) => shotsOfCamera(scene, id).length > 0);
  const label =
    top.length === 1 ? scene.objects[top[0]].name : `${top.length} objects`;

  let next = gone;
  if (used.length > 0) {
    const count = used.flatMap((id) => shotsOfCamera(scene, id)).length;
    const name = scene.objects[used[0]].name;
    const others = camerasOf(gone);
    const other =
      others.find((id) => id === gone.film.activeCameraId) ?? others[0];
    const answer = await useUi.getState().ask({
      title: `Delete ${used.length === 1 ? name : `${used.length} cameras`}?`,
      text: `${count === 1 ? "One shot uses" : `${count} shots use`} ${used.length === 1 ? "this camera" : "these cameras"}. Choose what ${count === 1 ? "it shows" : "they show"} instead. You can undo this.`,
      actions: [
        ...(other
          ? [
              {
                id: "other",
                label: `Use ${gone.objects[other].name}`,
                isPrimary: true,
              },
            ]
          : []),
        { id: "keep", label: "Keep the view without a camera" },
      ],
    });
    if (!answer) return;
    // Something else can change while the question is open.
    if (useScene.getState() !== scene) {
      notify("The scene changed. Nothing was deleted.");
      return;
    }
    if (answer.action === "other") {
      next = {
        ...gone,
        film: {
          ...gone.film,
          shots: gone.film.shots.map((shot, index) =>
            used.includes(scene.film.shots[index].cameraId ?? "")
              ? { ...shot, cameraId: other }
              : shot,
          ),
        },
      };
    }
  }
  const { viewCameraId, update } = useEditor.getState();
  edit(`Delete ${label}`, next, {
    selection: selectedIds().filter((id) => next.objects[id]),
  });
  if (viewCameraId && !next.objects[viewCameraId]) {
    update({ viewCameraId: null, view: "perspective" });
  }
}

/* Settings */

function changeCamera(
  id: ObjectId,
  change: (camera: CameraData) => CameraData,
  label: string,
  mergeKey?: string,
) {
  const scene = useScene.getState();
  const object = scene.objects[id];
  if (!object?.camera || isLocked(scene, id)) return;
  edit(
    `${label} of ${object.name}`,
    patchObject(scene, id, { camera: change(object.camera) }),
    { mergeKey: mergeKey && `${id}.camera.${mergeKey}` },
  );
}

export function setCamera(id: ObjectId, patch: Partial<CameraData>) {
  const keys = Object.keys(patch).join(" and ");
  changeCamera(
    id,
    (camera) => {
      const next = { ...camera, ...patch };
      // The picture needs some depth between both ends.
      if (next.far <= next.near) {
        if (patch.near !== undefined) next.far = next.near * 2 + 0.1;
        else next.near = next.far / 2;
      }
      return next;
    },
    `Change ${keys}`,
    keys,
  );
}

export function setDepthOfField(
  id: ObjectId,
  patch: Partial<CameraData["depthOfField"]>,
) {
  const keys = Object.keys(patch).join(" and ");
  changeCamera(
    id,
    (camera) => ({
      ...camera,
      depthOfField: { ...camera.depthOfField, ...patch },
    }),
    `Change depth of field ${keys}`,
    `depth.${keys}`,
  );
}

export function setMove(id: ObjectId, patch: Partial<CameraMove>) {
  const keys = Object.keys(patch).join(" and ");
  changeCamera(
    id,
    (camera) => ({ ...camera, move: { ...camera.move, ...patch } }),
    `Change movement ${keys}`,
    `move.${keys}`,
  );
}

export function setMoveType(id: ObjectId, type: MoveType) {
  changeCamera(
    id,
    (camera) => ({
      ...camera,
      move: { ...camera.move, ...moveInfo[type].start, type },
    }),
    `Use ${moveInfo[type].name.toLowerCase()}`,
  );
}

export function resetMove(id: ObjectId) {
  changeCamera(
    id,
    (camera) => ({ ...camera, move: staticMove }),
    "Reset movement",
  );
}

/** Looks at an object. It starts at the middle of the object. */
export function lookAtObject(id: ObjectId, objectId: ObjectId) {
  const scene = useScene.getState();
  if (!canTarget(scene, id, objectId)) {
    notify("A camera cannot look at something that moves with it.");
    return;
  }
  const offset = centerOffset(scene, objectId, now(), findBounds);
  changeCamera(
    id,
    (camera) => ({ ...camera, target: { type: "object", objectId, offset } }),
    `Aim at ${scene.objects[objectId].name}`,
  );
}

export function focusOnObject(id: ObjectId, objectId: ObjectId) {
  const scene = useScene.getState();
  if (!canTarget(scene, id, objectId)) {
    notify("A camera cannot focus on something that moves with it.");
    return;
  }
  const offset = centerOffset(scene, objectId, now(), findBounds);
  changeCamera(
    id,
    (camera) => ({ ...camera, focus: { mode: "object", objectId, offset } }),
    `Focus on ${scene.objects[objectId].name}`,
  );
}

/** Keeps the direction that the camera has now. */
export function clearTarget(id: ObjectId) {
  const scene = useScene.getState();
  const object = scene.objects[id];
  const pose = cameraPose(scene, id, now());
  if (!object?.camera || !pose || isLocked(scene, id)) return;
  const camera: CameraData = {
    ...object.camera,
    target: { type: "none" },
    follow: false,
    focusDistance: pose.focus,
    focus:
      object.camera.focus.mode === "target"
        ? { mode: "manual" }
        : object.camera.focus,
  };
  const next = patchObject(scene, id, { camera });
  edit(
    `Clear target of ${object.name}`,
    patchObject(next, id, {
      transform: transformForPose(next, id, now(), pose.position, pose.quaternion),
    }),
  );
}

/** Looks at a fixed point, which starts where the camera looks now. */
export function lookAtPoint(id: ObjectId, point?: Vector) {
  const pose = cameraPose(useScene.getState(), id, now());
  if (!pose) return;
  changeCamera(
    id,
    (camera) => ({
      ...camera,
      follow: false,
      target: { type: "point", point: point ?? poseToViewpoint(pose).target },
    }),
    "Aim at a point",
    "target.point",
  );
}

/* Placing */

/** Puts a camera at a place in the world. */
export function placeCamera(
  id: ObjectId,
  position: Vector3,
  quaternion: Quaternion,
  patch: Partial<CameraData> = {},
  label = "Move",
  mergeKey?: string,
) {
  const scene = useScene.getState();
  const object = scene.objects[id];
  if (!object?.camera || isLocked(scene, id)) return;
  const next = patchObject(scene, id, { camera: { ...object.camera, ...patch } });
  edit(
    `${label} ${object.name}`,
    patchObject(next, id, {
      transform: transformForPose(next, id, now(), position, quaternion),
    }),
    { mergeKey },
  );
}

/** Moves the current camera to where the editor looks from. */
export function alignCameraToView() {
  const id = currentCameraId();
  const view = viewportRuntime.api?.getCamera();
  if (!id || !view) return;
  const scene = useScene.getState();
  if (isLocked(scene, id)) {
    notify(`Unlock ${scene.objects[id].name} to move it.`);
    return;
  }
  const [position, target] = [
    new Vector3(...view.position),
    new Vector3(...view.target),
  ];
  placeCamera(id, position, lookRotation(position, target), {
    focusDistance: Math.max(0.01, position.distanceTo(target)),
  }, "Align");
  if (scene.objects[id].camera?.target.type !== "none") {
    notify("The camera moved. It still looks at its target.");
  }
}

/** Moves the editor view to where a camera is. The camera does not change. */
export function alignViewToCamera() {
  const id = viewedCameraId() ?? currentCameraId();
  const pose = cameraPose(useScene.getState(), id, now());
  if (!pose) return;
  const { position, target } = poseToViewpoint(pose);
  useEditor.getState().update({ view: "perspective" });
  viewportRuntime.api?.setCamera(position, target);
}

/** The subjects for a shot: selected objects that are not cameras or lights. */
export function selectedSubjects(): ObjectId[] {
  const scene = useScene.getState();
  return selectedIds().filter((id) => {
    const object = scene.objects[id];
    return object && !object.camera && !object.light;
  });
}

function readSubject(scene: SceneData, id: ObjectId): Subject | null {
  const box = worldBox(scene, id, now(), findBounds);
  if (box.isEmpty()) return null;
  const front = new Vector3(0, 0, 1)
    .transformDirection(worldMatrix(scene, id, now()))
    .setY(0);
  if (front.lengthSq() < 1e-6) front.set(0, 0, 1);
  return { box, front: front.normalize() };
}

/**
 * Places a camera for a kind of shot. Without a camera, it creates one. The
 * result is a normal camera that the user can move afterwards.
 */
export function applyShotPreset(
  presetId: ShotPresetId,
  subjectIds: ObjectId[],
  cameraId: ObjectId | null = null,
) {
  const preset = getShotPreset(presetId);
  const scene = useScene.getState();
  const known = subjectIds.flatMap((id) => {
    const subject = readSubject(scene, id);
    return subject ? [{ id, subject }] : [];
  });
  if (known.length < preset.subjects) {
    notify(
      preset.subjects === 2
        ? `${preset.name} needs two objects. Select both, and the one to look at last.`
        : "Select an object to look at first.",
    );
    return null;
  }
  const own = cameraId ? scene.objects[cameraId]?.camera : null;
  if (cameraId && isLocked(scene, cameraId)) {
    notify(`Unlock ${scene.objects[cameraId].name} to move it.`);
    return null;
  }
  const data = own
    ? { ...own, projection: "perspective" as const }
    : startData();
  data.focalLength = preset.focalLength;
  data.zoom = 1;
  const plan = preset.plan(
    known.map(({ subject }) => subject),
    data,
  );
  const [position, lookAt] = [
    new Vector3(...plan.position),
    new Vector3(...plan.lookAt),
  ];
  const rotation = lookRotation(position, lookAt);
  const focusId = known[plan.focusOn].id;
  const toObject = worldMatrix(scene, focusId, now()).invert();
  const offset = new Vector3(...plan.focusPoint).applyMatrix4(toObject);
  const canFocus = !cameraId || canTarget(scene, cameraId, focusId);
  Object.assign(data, {
    // The place comes from the preset, so nothing else may turn the camera.
    target: { type: "none" },
    follow: false,
    roll: plan.roll,
    focusDistance: Math.max(0.05, position.distanceTo(new Vector3(...plan.focusPoint))),
    focus: canFocus
      ? { mode: "object", objectId: focusId, offset: offset.toArray() }
      : { mode: "manual" },
  } satisfies Partial<CameraData>);
  const lean = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), plan.roll);
  const turned = rotation.multiply(lean);

  if (cameraId) {
    placeCamera(cameraId, position, turned, data, `Use ${preset.name} for`);
    return cameraId;
  }
  const { scene: next, id } = insertCamera(
    scene,
    data,
    position,
    turned,
    preset.name,
  );
  edit(`Add ${next.objects[id].name}`, next, { selection: [id] });
  return id;
}

/* Playback of one part */

/** Plays the movement of a camera from its start to its end. */
export function previewMove(id: ObjectId) {
  const scene = useScene.getState();
  const camera = scene.objects[id]?.camera;
  if (!camera || camera.move.type === "static") return;
  const { shots } = scene.film;
  const uses = shotsOfCamera(scene, id);
  const current = shotIndexAt(shots, now());
  const index = uses.includes(current) ? current : uses[0];
  const from = index === undefined ? 0 : shotStart(shots, index);
  const end =
    index === undefined ? currentDuration() : from + shots[index].duration;
  const start = from + camera.move.start;
  if (start >= end) {
    notify("The movement starts after the end of its shot. Make the shot longer.");
    return;
  }
  viewThrough(id);
  usePlayback.getState().update({
    time: start,
    playing: true,
    stopAt: Math.min(end, start + camera.move.duration),
  });
}

export function previewShot(index: number) {
  const { shots } = film();
  const start = shotStart(shots, index);
  showShotView(index);
  usePlayback.getState().update({
    time: start,
    playing: true,
    // The end belongs to the next shot, so stop just before it.
    stopAt: start + shots[index].duration - 0.001,
  });
}

/* Shots */

function changeShots(
  label: string,
  shots: Shot[],
  options?: { mergeKey?: string },
) {
  const scene = useScene.getState();
  edit(label, { ...scene, film: { ...scene.film, shots } }, options);
  // The playhead must stay inside a shorter film.
  const end = currentDuration();
  if (now() > end) usePlayback.getState().update({ time: end });
}

function patchShot(
  id: string,
  patch: Partial<Shot>,
  label: string,
  mergeKey?: string,
) {
  const { shots } = film();
  const shot = shots.find((item) => item.id === id);
  if (!shot) return;
  changeShots(
    `${label} ${shot.name}`,
    shots.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    { mergeKey: mergeKey && `shot.${id}.${mergeKey}` },
  );
}

function shotName(shots: Shot[]) {
  let number = shots.length + 1;
  while (shots.some(({ name }) => name === `Shot ${number}`)) number += 1;
  return `Shot ${number}`;
}

/** Adds a shot after another one, with the current camera and a hard cut. */
export function addShot(
  after = film().shots.length - 1,
  cameraId = currentCameraId(),
) {
  const { shots } = film();
  const view = viewportRuntime.api?.getCamera();
  const shot: Shot = {
    id: createId(),
    name: shotName(shots),
    duration: 4,
    cameraId,
    viewpoint: view ?? shots[0].viewpoint,
    transition: { type: "cut", duration: 1 },
  };
  changeShots(`Add ${shot.name}`, shots.toSpliced(after + 1, 0, shot));
  usePlayback
    .getState()
    .update({ time: shotStart(film().shots, after + 1), playing: false });
  showShotView(after + 1);
}

export function renameShot(id: string, name: string) {
  const text = name.trim();
  if (text) patchShot(id, { name: text.slice(0, 200) }, "Rename");
}

export function duplicateShot(id: string) {
  const { shots } = film();
  const index = shots.findIndex((shot) => shot.id === id);
  if (index < 0) return;
  const name = `${shots[index].name} copy`.slice(0, 200);
  const copy = { ...structuredClone(shots[index]), id: createId(), name };
  changeShots(`Duplicate ${shots[index].name}`, shots.toSpliced(index + 1, 0, copy));
}

export function deleteShot(id: string) {
  const { shots } = film();
  if (shots.length === 1) {
    notify("A film needs at least one shot.");
    return;
  }
  const shot = shots.find((item) => item.id === id);
  if (!shot) return;
  changeShots(
    `Delete ${shot.name}`,
    shots.filter((item) => item !== shot),
  );
}

/** Moves a shot to another place in the film. */
export function moveShot(id: string, to: number) {
  const { shots } = film();
  const from = shots.findIndex((shot) => shot.id === id);
  const place = Math.min(shots.length - 1, Math.max(0, to));
  if (from < 0 || from === place) return;
  changeShots(
    `Move ${shots[from].name}`,
    shots.toSpliced(from, 1).toSpliced(place, 0, shots[from]),
  );
}

export function setShotCamera(id: string, cameraId: ObjectId | null) {
  const scene = useScene.getState();
  const index = scene.film.shots.findIndex((shot) => shot.id === id);
  const shot = scene.film.shots[index];
  if (!shot || (cameraId && !scene.objects[cameraId]?.camera)) return;
  const pose =
    cameraId === null
      ? cameraPose(scene, shot.cameraId, shotStart(scene.film.shots, index))
      : null;
  patchShot(
    id,
    // Without a camera, the shot keeps the last picture of its camera.
    { cameraId, ...(pose && { viewpoint: poseToViewpoint(pose) }) },
    "Change camera of",
  );
  if (shotIndexAt(film().shots, now()) === index) showShotView(index);
}

/** Saves the editor view in a shot without a camera. */
export function setShotViewpoint(id: string) {
  const viewpoint = viewportRuntime.api?.getCamera();
  if (viewpoint) patchShot(id, { viewpoint }, "Change view of");
}

const limitDuration = (value: number) => {
  const [min, max] = shotLimits.duration;
  return Math.min(max, Math.max(min, Math.round(value * 1000) / 1000));
};

/** Changes the length. All later shots move. */
export function setShotDuration(id: string, duration: number) {
  if (!Number.isFinite(duration)) return;
  patchShot(
    id,
    { duration: limitDuration(duration) },
    "Change length of",
    "duration",
  );
}

/** Moves the cut before a shot. The shot before it gets longer or shorter. */
export function setShotStart(id: string, start: number) {
  const { shots } = film();
  const index = shots.findIndex((shot) => shot.id === id);
  if (index < 1 || !Number.isFinite(start)) return;
  const [before, shot] = [shots[index - 1], shots[index]];
  const total = before.duration + shot.duration;
  const [min] = shotLimits.duration;
  const from = shotStart(shots, index - 1);
  const first = limitDuration(
    Math.min(total - min, Math.max(min, start - from)),
  );
  changeShots(
    `Move the start of ${shot.name}`,
    shots.map((item) => {
      if (item === before) return { ...item, duration: first };
      if (item === shot) return { ...item, duration: limitDuration(total - first) };
      return item;
    }),
    { mergeKey: `shot.${id}.start` },
  );
}

export function setShotEnd(id: string, end: number) {
  const { shots } = film();
  const index = shots.findIndex((shot) => shot.id === id);
  if (index >= 0) setShotDuration(id, end - shotStart(shots, index));
}

export function setTransition(id: string, patch: Partial<ShotTransition>) {
  const shot = film().shots.find((item) => item.id === id);
  if (!shot) return;
  patchShot(
    id,
    { transition: { ...shot.transition, ...patch } },
    "Change start of",
    `transition.${Object.keys(patch).join()}`,
  );
}

/** Turns the fixed views of the shots into real cameras. */
export function createShotCameras() {
  let scene: SceneData = useScene.getState();
  const newIds: ObjectId[] = [];
  const shots = scene.film.shots.map((shot) => {
    if (shot.cameraId) return shot;
    const [position, target] = [
      new Vector3(...shot.viewpoint.position),
      new Vector3(...shot.viewpoint.target),
    ];
    const data = startData({ focusDistance: position.distanceTo(target) });
    data.focalLength = focalLengthFor(VIEWPOINT_FOV, data);
    const added = insertCamera(
      scene,
      data,
      position,
      lookRotation(position, target),
      `${shot.name} camera`,
    );
    scene = added.scene;
    newIds.push(added.id);
    return { ...shot, cameraId: added.id };
  });
  if (newIds.length === 0) return;
  edit(
    `Create ${newIds.length} shot cameras`,
    { ...scene, film: { ...scene.film, shots } },
    { selection: newIds.slice(-1) },
  );
  viewThrough(null);
  notify(
    `Created ${newIds.length} ${newIds.length === 1 ? "camera" : "cameras"} from the shots`,
  );
}
