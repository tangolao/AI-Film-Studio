import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { Quaternion, Vector3 } from "three";
import { startLibrary } from "../src/assets/library";
import {
  addCameraFromView,
  addShot,
  applyShotPreset,
  clearTarget,
  createShotCameras,
  deleteShot,
  duplicateShot,
  focusOnObject,
  lookAtObject,
  lookAtPoint,
  moveShot,
  placeCamera,
  renameShot,
  resetMove,
  setActiveCamera,
  setCamera,
  setDepthOfField,
  setMove,
  setMoveType,
  setShotCamera,
  setShotDuration,
  setShotEnd,
  setShotStart,
  setTransition,
} from "../src/cinema/actions";
import {
  camerasOf,
  canTarget,
  transformForPose,
} from "../src/cinema/changes";
import {
  cameraClock,
  cameraPose,
  filmPose,
  viewpointPose,
  type CameraPose,
} from "../src/cinema/evaluate";
import { exportFrame } from "../src/cinema/exportFrame";
import {
  blurStrength,
  fieldOfView,
  focalLengthFor,
  sharpRange,
} from "../src/cinema/lens";
import { CameraPair, poseBlur } from "../src/cinema/runtime";
import { parseCamera } from "../src/cinema/schema";
import { getShotPreset, shotPresetIds } from "../src/cinema/shotPresets";
import { moveTypes } from "../src/cinema/types";
import { createCameraData, defaultCamera } from "../src/cinema/values";
import { redo, undo } from "../src/history/history";
import { readLiveProject, showProject } from "../src/project/liveProject";
import { readPackage, writePackage } from "../src/project/package";
import { buildReadyScene, modelsOf } from "../src/project/readyScenes";
import { parseProject } from "../src/project/schema";
import { createProject } from "../src/project/templates";
import { defaultRender } from "../src/rendering/settings";
import {
  addPrimitive,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  renameObject,
  reparent,
  select,
  setLocked,
  setTransforms,
} from "../src/scene/actions";
import {
  createCamera,
  createEmptyScene,
  createRiverRunScene,
} from "../src/scene/factory";
import { canSetParent } from "../src/scene/hierarchy";
import { insertObject, patchObject } from "../src/scene/operations";
import type { ObjectId, SceneData, Vector } from "../src/scene/types";
import { useAssets } from "../src/store/useAssetStore";
import { useEditor } from "../src/store/useEditorStore";
import { useHistory } from "../src/store/useHistoryStore";
import { usePlayback } from "../src/store/usePlaybackStore";
import { useProject } from "../src/store/useProjectStore";
import { useScene } from "../src/store/useSceneStore";
import { useUi } from "../src/store/useUiStore";
import { durationOf, shotStart } from "../src/timeline/timeline";
import {
  importModel,
  MemoryAssetStorage,
  objectNamed,
  resetScene,
  toVersion4,
} from "./support/helpers";

const scene = () => useScene.getState();
const shots = () => scene().film.shots;
const cameraOf = (id: ObjectId) => {
  const camera = scene().objects[id]?.camera;
  assert.ok(camera);
  return camera;
};
const poseAt = (id: ObjectId, time: number) => {
  const pose = cameraPose(scene(), id, time);
  assert.ok(pose);
  return pose;
};
const forward = ({ quaternion }: CameraPose) =>
  new Vector3(0, 0, -1).applyQuaternion(quaternion);

function near(actual: Vector3, expected: Vector3 | Vector, text = "Point") {
  const point = Array.isArray(expected) ? new Vector3(...expected) : expected;
  assert.ok(
    actual.distanceTo(point) < 1e-4,
    `${text}: ${actual.toArray().join()} is not ${point.toArray().join()}`,
  );
}

function newCamera(position: Vector = [0, 1, 5]) {
  const id = addCameraFromView();
  assert.ok(id);
  placeCamera(id, new Vector3(...position), new Quaternion());
  return id;
}

function answerWith(action: string | null) {
  const questions: string[] = [];
  useUi.setState({
    ask: async ({ text }) => {
      questions.push(text);
      return action === null ? null : { action, text: "" };
    },
  });
  return questions;
}

function saved() {
  const result = parseProject(JSON.parse(JSON.stringify(readLiveProject())));
  assert.ok(result.ok, result.ok ? "" : result.message);
  return result;
}

let storage: MemoryAssetStorage;

beforeEach(async () => {
  storage = new MemoryAssetStorage();
  useAssets.setState({ records: {}, problems: {}, jobs: [] });
  await startLibrary(storage);
  const now = new Date().toISOString();
  useProject.setState({
    id: "film",
    name: "Film",
    createdAt: now,
    modifiedAt: now,
    assets: [],
  });
  usePlayback.setState({ time: 0, playing: false, stopAt: null });
  resetScene(createEmptyScene());
  useEditor.setState({ view: "perspective", viewCameraId: null });
});

/* Cameras */

test("cameras can be added, copied, grouped, deleted, and undone", async () => {
  const id = newCamera();
  assert.equal(scene().film.activeCameraId, id);
  select([id]);
  duplicateSelection();
  assert.deepEqual(
    camerasOf(scene()).map((item) => scene().objects[item].name),
    ["Camera", "Camera 2"],
  );
  setCamera(id, { focalLength: 85 });
  assert.equal(cameraOf(objectNamed("Camera 2").id).focalLength, 25);
  assert.equal(scene().film.activeCameraId, id);

  select(camerasOf(scene()));
  groupSelection();
  deleteSelection();
  assert.deepEqual(scene().objects, {});
  assert.equal(scene().film.activeCameraId, null);
  undo();
  assert.equal(camerasOf(scene()).length, 2);
  assert.equal(scene().film.activeCameraId, id);
  redo();
  assert.equal(camerasOf(scene()).length, 0);
});

test("a camera from the view shows almost the same picture", () => {
  const id = addCameraFromView() as string;
  const pose = poseAt(id, 0);
  const view = viewpointPose({ position: [5, 3, 7], target: [0, 1, 0] });
  near(pose.position, view.position);
  near(forward(pose), forward(view), "Direction");
  assert.ok(Math.abs(pose.halfHeight / view.halfHeight - 1) < 0.02);
});

test("a locked camera does not change", () => {
  const id = newCamera();
  const before = scene().objects[id];
  setLocked([id], true);
  setCamera(id, { focalLength: 200 });
  setMoveType(id, "orbit");
  lookAtPoint(id, [9, 9, 9]);
  placeCamera(id, new Vector3(9, 9, 9), new Quaternion());
  assert.deepEqual(scene().objects[id], { ...before, locked: true });
});

/* Lens */

test("focal length, sensor, and field of view always agree", () => {
  const lens = {
    ...defaultCamera,
    focalLength: 50,
    aspect: { width: 3, height: 2 },
  };
  // Known values of a full frame camera with a 50 mm lens.
  assert.ok(Math.abs(fieldOfView(lens).horizontal - 39.6) < 0.05);
  assert.ok(Math.abs(fieldOfView(lens).vertical - 26.99) < 0.05);

  for (const aspect of [
    { width: 16, height: 9 },
    { width: 9, height: 16 },
    { width: 2.39, height: 1 },
  ]) {
    for (const zoom of [1, 2.5]) {
      const camera = { ...lens, aspect, zoom };
      const { vertical } = fieldOfView(camera);
      assert.ok(Math.abs(focalLengthFor(vertical, camera) - 50) < 1e-9);
    }
  }
  // A crop to 16:9 keeps the width of the sensor.
  const wide = fieldOfView({ ...lens, aspect: { width: 16, height: 9 } });
  assert.ok(Math.abs(wide.horizontal - fieldOfView(lens).horizontal) < 1e-9);
});

test("the blur follows the lens formula", () => {
  const lens = { ...defaultCamera, focalLength: 85 };
  const strength = blurStrength(lens, 2, 2);
  // 85² / (2 × 1915) = 1.886 mm on a used height of 20.25 mm, as a radius.
  assert.ok(Math.abs(strength - 1.8864 / 20.25 / 2) < 1e-4);
  assert.ok(Math.abs(blurStrength(lens, 4, 2) - strength / 2) < 1e-9);
  const { near: from, far: to } = sharpRange(lens, 2, 2);
  assert.ok(from < 2 && to > 2 && to < 2.2);
  assert.equal(sharpRange({ ...lens, focalLength: 10 }, 22, 5).far, Infinity);
});

test("a picture with another shape never shows more than the camera", () => {
  const pose = viewpointPose({ position: [0, 0, 5], target: [0, 0, 0] });
  const camera = { ...pose, aspect: 16 / 9 };
  const pair = new CameraPair();
  const size = (ratio: number) => {
    const { fov, aspect } = pair.apply(camera, ratio) as unknown as {
      fov: number;
      aspect: number;
    };
    const height = Math.tan((fov * Math.PI) / 360);
    return [height * aspect, height];
  };
  const [width, height] = size(16 / 9);
  assert.ok(Math.abs(height - pose.halfHeight) < 1e-9);
  for (const ratio of [9 / 16, 1, 2.39]) {
    const [w, h] = size(ratio);
    assert.ok(w <= width + 1e-9 && h <= height + 1e-9);
    assert.ok(Math.abs(w - width) < 1e-9 || Math.abs(h - height) < 1e-9);
  }
});

test("the size of an exported image follows the shape", () => {
  const custom = { width: 1000, height: 500 };
  const settings = { exportRatio: null, exportCustom: custom };
  const frame = (size: 1080 | 2160 | "view" | "custom", ratio: number) =>
    Object.values(exportFrame({ ...settings, exportSize: size }, ratio, 700));
  assert.deepEqual(frame(1080, 16 / 9), [1920, 1080]);
  assert.deepEqual(frame(1080, 9 / 16), [1080, 1920]);
  assert.deepEqual(frame("view", 2), [1400, 700]);
  assert.deepEqual(frame("custom", 1), [1000, 500]);
  // Too long for the limit, so the whole image gets smaller.
  assert.deepEqual(frame(2160, 10), [8192, 819]);
  assert.deepEqual(
    exportFrame(
      { ...settings, exportSize: 720, exportRatio: { width: 1, height: 1 } },
      2,
      700,
    ),
    { width: 720, height: 720 },
  );
});

test("near and far can never cross", () => {
  const id = newCamera();
  setCamera(id, { near: 50, far: 60 });
  setCamera(id, { near: 80 });
  assert.ok(cameraOf(id).far > 80);
  setCamera(id, { far: 1 });
  assert.ok(cameraOf(id).near < 1);
  assert.equal(saved().warnings.length, 0);
});

/* Targets */

function cube(position: Vector) {
  addPrimitive("cube");
  const id = useEditor.getState().selectedIds[0];
  setTransforms(
    new Map([[id, { position, rotation: [0, 0, 0], scale: [1, 1, 1] }]]),
  );
  return id;
}

test("a camera keeps looking at its target", () => {
  const id = newCamera();
  const target = cube([2, 0, 0]);
  lookAtObject(id, target);
  const looksAt = (point: Vector) => {
    const pose = poseAt(id, 0);
    near(
      forward(pose),
      new Vector3(...point).sub(pose.position).normalize(),
      "Direction",
    );
  };
  looksAt([2, 0, 0]);
  renameObject(target, "Hero");
  setTransforms(
    new Map([
      [target, { position: [-3, 2, 1], rotation: [1, 0, 0], scale: [1, 1, 1] }],
    ]),
  );
  looksAt([-3, 2, 1]);
  select([target]);
  groupSelection();
  looksAt([-3, 2, 1]);
});

test("clearing a target keeps the picture", () => {
  const id = newCamera();
  lookAtObject(id, cube([2, 0, 0]));
  setCamera(id, { roll: 0.3 });
  const before = poseAt(id, 0);
  clearTarget(id);
  const after = poseAt(id, 0);
  assert.equal(cameraOf(id).target.type, "none");
  near(after.position, before.position);
  assert.ok(after.quaternion.angleTo(before.quaternion) < 1e-4);
});

test("a deleted target becomes a fixed point", () => {
  const id = newCamera();
  const target = cube([2, 0, 0]);
  lookAtObject(id, target);
  focusOnObject(id, target);
  const { focus, quaternion } = poseAt(id, 0);
  select([target]);
  deleteSelection();
  assert.deepEqual(cameraOf(id).target, { type: "point", point: [2, 0, 0] });
  assert.equal(cameraOf(id).focus.mode, "manual");
  assert.ok(Math.abs(poseAt(id, 0).focus - focus) < 1e-6);
  assert.ok(poseAt(id, 0).quaternion.angleTo(quaternion) < 1e-6);
  undo();
  assert.equal(cameraOf(id).target.type, "object");
});

test("cameras cannot depend on themselves", () => {
  const id = newCamera();
  const child = cube([0, 0, 0]);
  reparent([child], id);
  assert.equal(canTarget(scene(), id, id), false);
  assert.equal(canTarget(scene(), id, child), false);
  lookAtObject(id, child);
  assert.equal(cameraOf(id).target.type, "none");

  const other = newCamera([3, 1, 3]);
  lookAtObject(id, other);
  assert.equal(canTarget(scene(), other, id), false);
  assert.equal(canTarget(scene(), other, child), false);
  // A target cannot move into its camera either.
  assert.equal(canSetParent(scene(), other, id), false);
});

test("the copy of a camera looks at the copy of its target", () => {
  const id = newCamera();
  const target = cube([2, 0, 0]);
  lookAtObject(id, target);
  select([id, target]);
  duplicateSelection();
  const [cameraCopy, targetCopy] = useEditor.getState().selectedIds;
  const copy = cameraOf(cameraCopy).target;
  assert.ok(copy.type === "object" && copy.objectId === targetCopy);
});

test("a camera follows a moving object, with and without smoothing", () => {
  resetScene(createRiverRunScene());
  const id = newCamera([0, 3, 9]);
  lookAtObject(id, "skimmer");
  const start = poseAt(id, 0);
  setCamera(id, { follow: true });
  near(poseAt(id, 0).position, start.position);
  const target = (time: number) => poseAt(id, time).pivot;
  near(
    poseAt(id, 2).position.sub(start.position),
    target(2).sub(target(0)),
    "Way of the camera",
  );
  const sharp = target(2);
  setCamera(id, { smoothing: 1 });
  assert.ok(target(2).distanceTo(sharp) > 0.01);
  // The same time gives the same place, whatever came before.
  const first = target(2).toArray();
  target(7);
  target(0.5);
  assert.deepEqual(target(2).toArray(), first);
});

/* Movement */

test("every movement starts at the camera and ends at its goal", () => {
  const id = newCamera([0, 1, 5]);
  setCamera(id, { focusDistance: 5 });
  const ends: Partial<Record<(typeof moveTypes)[number], Vector>> = {
    static: [0, 1, 5],
    pan: [0, 1, 5],
    tilt: [0, 1, 5],
    dollyIn: [0, 1, 3],
    dollyOut: [0, 1, 7],
    truckLeft: [-2, 1, 5],
    truckRight: [2, 1, 5],
    pedestalUp: [0, 3, 5],
    pedestalDown: [0, -1, 5],
    orbit: [5, 1, 0],
    tracking: [2, 1, 5],
    crane: [0, 3, 4.2],
  };
  for (const type of moveTypes) {
    setMoveType(id, type);
    setMove(id, {
      start: 1,
      duration: 2,
      distance: 2,
      angle: Math.PI / 2,
    });
    near(poseAt(id, 0).position, [0, 1, 5], `${type} before`);
    near(poseAt(id, 1).position, [0, 1, 5], `${type} start`);
    near(poseAt(id, 3).position, ends[type] as Vector, `${type} end`);
    near(poseAt(id, 9).position, ends[type] as Vector, `${type} after`);
  }
  setMoveType(id, "pan");
  setMove(id, { start: 0, duration: 1, angle: Math.PI / 2 });
  near(forward(poseAt(id, 1)), [-1, 0, 0], "Pan");
  setMoveType(id, "tilt");
  setMove(id, { angle: Math.PI / 4 });
  near(forward(poseAt(id, 1)), [0, Math.SQRT1_2, -Math.SQRT1_2], "Tilt");
  setMoveType(id, "orbit");
  near(poseAt(id, 0.5).pivot, [0, 1, 0], "Middle of the orbit");
  resetMove(id);
  assert.deepEqual(cameraOf(id).move, defaultCamera.move);
});

test("scrubbing in any order gives the same film", () => {
  resetScene(createRiverRunScene());
  const id = newCamera([4, 2, 6]);
  lookAtObject(id, "skimmer");
  setCamera(id, { smoothing: 0.8 });
  for (const type of ["orbit", "tracking", "crane"] as const) {
    setMoveType(id, type);
    setShotCamera(shots()[1].id, id);
    setTransition(shots()[1].id, { type: "smooth", duration: 2 });
    const picture = (time: number) => {
      const { position, quaternion, focus } = filmPose(scene(), time);
      return [...position.toArray(), ...quaternion.toArray(), focus].join();
    };
    const times = Array.from({ length: 60 }, (_, index) => index * 0.25);
    const forwards = times.map(picture);
    const backwards = times.toReversed().map(picture).toReversed();
    assert.deepEqual(backwards, forwards);
  }
});

test("movements belong to the shot and move with it", () => {
  const id = newCamera();
  assert.equal(cameraClock(scene(), id, 3), 3, "without a shot");
  setShotCamera(shots()[1].id, id);
  assert.equal(cameraClock(scene(), id, 2), 0, "before its shot");
  assert.equal(cameraClock(scene(), id, 6), 1);
  setShotDuration(shots()[0].id, 2);
  assert.equal(cameraClock(scene(), id, 6), 4);
  setShotCamera(shots()[2].id, id);
  assert.equal(cameraClock(scene(), id, 7.5), 0.5, "starts again");
});

test("a camera can be placed at any moment of its movement", () => {
  const id = newCamera();
  setCamera(id, { focusDistance: 3 });
  const place = new Vector3(2, 3, 4);
  const turn = new Quaternion().setFromAxisAngle(
    new Vector3(0, 1, 0),
    0.7,
  );
  for (const type of ["dollyIn", "truckLeft", "crane", "pan", "orbit"] as const) {
    setMoveType(id, type);
    const transform = transformForPose(scene(), id, 2.5, place, turn);
    const moved = patchObject(scene(), id, { transform });
    const pose = cameraPose(moved, id, 2.5);
    assert.ok(pose);
    assert.ok(pose.position.distanceTo(place) < 0.02, type);
  }
});

/* Shots */

test("shots can be added, renamed, copied, moved, and deleted", () => {
  const id = newCamera();
  addShot(0, id);
  assert.deepEqual(
    shots().map(({ name }) => name),
    ["Departure", "Shot 4", "Flyby", "Horizon"],
  );
  const shot = shots()[1];
  assert.equal(shot.cameraId, id);
  assert.equal(shot.transition.type, "cut");
  assert.equal(usePlayback.getState().time, 5);
  renameShot(shot.id, "  Hello  ");
  renameShot(shot.id, " ");
  duplicateShot(shot.id);
  moveShot(shot.id, 0);
  assert.deepEqual(
    shots().map(({ name }) => name),
    ["Hello", "Departure", "Hello copy", "Flyby", "Horizon"],
  );
  assert.equal(new Set(shots().map((item) => item.id)).size, 5);
  while (shots().length > 1) deleteShot(shots()[0].id);
  deleteShot(shots()[0].id);
  assert.equal(shots().length, 1, "the last shot stays");
  while (useHistory.getState().position > 0) undo();
  assert.equal(shots().length, 3);
  assert.equal(shots()[0].name, "Departure");
});

test("shot times stay valid", () => {
  const [first, second, third] = shots();
  setShotDuration(first.id, 0);
  assert.equal(shots()[0].duration, 0.1);
  setShotDuration(first.id, Number.NaN);
  assert.equal(shots()[0].duration, 0.1);
  setShotDuration(first.id, 5);

  // Moving a start keeps the end of the shot.
  setShotStart(second.id, 3);
  assert.deepEqual(shots().map(({ duration }) => duration), [3, 7, 5]);
  setShotStart(second.id, 99);
  assert.ok(shots()[1].duration >= 0.1);
  assert.equal(shotStart(shots(), 2), 10);
  setShotEnd(third.id, 12);
  assert.equal(shots()[2].duration, 2);

  usePlayback.setState({ time: 12 });
  setShotDuration(third.id, 1);
  assert.equal(usePlayback.getState().time, durationOf(shots()));
});

test("deleting a used camera asks for another one", async () => {
  const [main, other] = [newCamera([0, 1, 5]), newCamera([5, 1, 0])];
  setShotCamera(shots()[0].id, main);
  setShotCamera(shots()[2].id, main);
  const picture = filmPose(scene(), 0).position.clone();

  const questions = answerWith(null);
  select([main]);
  deleteSelection();
  await new Promise(setImmediate);
  assert.ok(scene().objects[main], "cancel keeps everything");
  assert.match(questions[0], /2 shots use/);

  answerWith("other");
  deleteSelection();
  await new Promise(setImmediate);
  assert.deepEqual(
    shots().map(({ cameraId }) => cameraId),
    [other, null, other],
  );
  assert.equal(scene().film.activeCameraId, other);
  undo();

  answerWith("keep");
  select([main]);
  deleteSelection();
  await new Promise(setImmediate);
  assert.equal(shots()[0].cameraId, null);
  near(filmPose(scene(), 0).position, picture, "View of the shot");
  assert.equal(saved().warnings.length, 0);
});

test("cuts are hard, and flights blend everything", () => {
  const [a, b] = [newCamera([0, 1, 5]), newCamera([10, 1, 5])];
  setCamera(a, { focalLength: 25, focusDistance: 2 });
  setCamera(b, { focalLength: 100, focusDistance: 8 });
  setShotCamera(shots()[0].id, a);
  setShotCamera(shots()[1].id, b);
  setTransition(shots()[1].id, { type: "cut" });
  near(filmPose(scene(), 4.999).position, [0, 1, 5]);
  near(filmPose(scene(), 5).position, [10, 1, 5]);

  setTransition(shots()[1].id, { type: "smooth", duration: 2 });
  near(filmPose(scene(), 5).position, [0, 1, 5]);
  const middle = filmPose(scene(), 6);
  near(middle.position, [5, 1, 5]);
  // The lens changes by the same factor in equal times.
  assert.ok(Math.abs(middle.halfHeight - 20.25 / 100) < 1e-6);
  assert.ok(Math.abs(middle.focus - 4) < 1e-6);
  near(filmPose(scene(), 7).position, [10, 1, 5]);

  setCamera(b, { projection: "orthographic" });
  near(filmPose(scene(), 5).position, [10, 1, 5], "no blend");
});

test("fixed views of the first versions become cameras without a jump", () => {
  resetScene(createRiverRunScene());
  const before = [0, 5, 10].map((time) => filmPose(scene(), time + 3));
  createShotCameras();
  assert.equal(camerasOf(scene()).length, 3);
  assert.ok(shots().every(({ cameraId }) => cameraId));
  before.forEach((pose, index) => {
    const after = filmPose(scene(), index * 5 + 3);
    near(after.position, pose.position);
    near(forward(after), forward(pose), "Direction");
    assert.ok(Math.abs(after.halfHeight - pose.halfHeight) < 1e-6);
  });
});

/* Focus */

test("each camera has its own depth of field", () => {
  const id = newCamera();
  setCamera(id, { focalLength: 85 });
  assert.equal(poseBlur(poseAt(id, 0), defaultRender), null);
  setDepthOfField(id, { enabled: true, fStop: 2, maxBlur: 1 });
  focusOnObject(id, cube([0, 1, 1]));
  const blur = poseBlur(poseAt(id, 0), defaultRender);
  assert.ok(blur && Math.abs(blur.distance - 4) < 1e-6);
  assert.ok(blur.strength > 0);
  // Without a camera, the setting of the project counts.
  const project = structuredClone(defaultRender);
  project.effects.depthOfField.enabled = true;
  const free = viewpointPose({ position: [0, 0, 3], target: [0, 0, 0] });
  assert.equal(poseBlur(free, project)?.distance, 3);
  setCamera(id, { projection: "orthographic" });
  assert.equal(poseBlur(poseAt(id, 0), defaultRender), null);
});

/* Shot presets */

test("every shot preset shows its subjects", async () => {
  const model = await importModel("person-parts.glb");
  const { createModelObject } = await import("../src/scene/factory");
  let next: SceneData = createEmptyScene();
  const people = ([-0.8, 0.8] as const).map((x) => {
    const person = createModelObject(model);
    person.transform = {
      position: [x, 0, 0],
      rotation: [0, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0],
      scale: [1, 1, 1],
    };
    next = insertObject(next, person);
    return person.id;
  });
  resetScene(next);

  for (const presetId of shotPresetIds) {
    const id = applyShotPreset(presetId, people);
    assert.ok(id, presetId);
    const pose = poseAt(id, 0);
    const { focus } = cameraOf(id);
    assert.ok(focus.mode === "object" && pose.focus > 0.05, presetId);
    // The point of interest is inside of the picture.
    const camera = new CameraPair().apply(pose, pose.aspect as number);
    const point = new Vector3(...focus.offset)
      .applyMatrix4(
        (await import("../src/scene/matrices")).worldMatrix(
          scene(),
          focus.objectId,
          0,
        ),
      )
      .project(camera);
    assert.ok(
      Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) < 1,
      `${presetId} misses its subject: ${point.toArray().join()}`,
    );
    assert.ok(pose.position.y > 0, `${presetId} is below the ground`);
  }
  assert.equal(camerasOf(scene()).length, shotPresetIds.length);
  assert.equal(getShotPreset("twoShot").subjects, 2);
  assert.equal(applyShotPreset("twoShot", [people[0]]), null);
  // On an existing camera, it changes that one and is one undo step.
  const [first] = camerasOf(scene());
  const steps = useHistory.getState().position;
  applyShotPreset("closeUp", people, first);
  assert.equal(useHistory.getState().position, steps + 1);
  assert.equal(camerasOf(scene()).length, shotPresetIds.length);
});

/* Projects */

test("cameras and shots survive saving, JSON, and a package", async () => {
  const id = newCamera();
  const target = cube([1, 0, 0]);
  lookAtObject(id, target);
  focusOnObject(id, target);
  setMoveType(id, "orbit");
  setDepthOfField(id, { enabled: true, fStop: 1.4 });
  setCamera(id, { aspect: { width: 9, height: 16 }, smoothing: 0.4, follow: true });
  addShot(2, id);
  setTransition(shots()[3].id, { type: "smooth", duration: 0.7 });
  setActiveCamera(id);
  useEditor.setState({ view: "camera", viewCameraId: id });

  const { project, warnings } = saved();
  assert.deepEqual(warnings, []);
  // JSON has no negative zero.
  const plain = JSON.parse(JSON.stringify(readLiveProject().scene));
  assert.deepEqual(project.scene, plain);
  assert.equal(project.camera.cameraId, id);

  const packed = await readPackage(await writePackage(readLiveProject(), []));
  assert.deepEqual(packed.project.scene, project.scene);
  resetScene(createEmptyScene());
  showProject(packed.project);
  assert.equal(useEditor.getState().viewCameraId, id);
  assert.equal(filmPose(scene(), 16).focus, filmPose(project.scene, 16).focus);
});

test("projects of version 4 keep their shots", () => {
  const old = toVersion4(createProject("river", "Old"));
  const result = parseProject(old);
  assert.ok(result.ok, result.ok ? "" : result.message);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(
    result.project.scene.film.shots,
    createProject("river", "New").scene.film.shots,
  );
  assert.equal(result.project.scene.film.activeCameraId, null);
  assert.equal(result.project.scene.render.exportSource, "view");
});

test("damaged cameras are replaced and never lose the film", () => {
  const [id, other] = [newCamera(), newCamera()];
  lookAtObject(id, cube([1, 0, 0]));
  setShotCamera(shots()[0].id, id);
  const project = JSON.parse(JSON.stringify(readLiveProject()));
  project.scene.objects[id].camera.target.objectId = "gone";
  project.scene.objects[other].camera.focalLength = -5;
  project.scene.film.shots[1].cameraId = "gone";
  project.scene.film.activeCameraId = "gone";
  project.camera = { ...project.camera, view: "camera", cameraId: "gone" };
  const result = parseProject(project);
  assert.ok(result.ok, result.ok ? "" : result.message);
  assert.equal(result.warnings.length, 3);
  const next = result.project.scene;
  assert.equal(next.objects[id].camera?.target.type, "none");
  assert.deepEqual(next.objects[other].camera, defaultCamera);
  assert.equal(next.film.shots[1].cameraId, null);
  assert.equal(next.film.activeCameraId, null);
  assert.equal(result.project.camera.cameraId, null);
});

test("wrong camera values are refused", () => {
  const wrong = (patch: object) =>
    assert.throws(() => parseCamera({ ...createCameraData(), ...patch }, "camera"));
  wrong({ near: 5, far: 2 });
  wrong({ aspect: { width: 100, height: 1 } });
  wrong({ sensor: { width: 0, height: 24 } });
  wrong({ move: { ...defaultCamera.move, type: "teleport" } });
  wrong({ move: { ...defaultCamera.move, duration: 0 } });
  wrong({ depthOfField: { enabled: true, fStop: 0, maxBlur: 1 } });
  wrong({ target: { type: "object", objectId: "../x", offset: [0, 0, 0] } });
});

test("the ready films use every camera and never leave their subject", async () => {
  for (const id of ["conversation", "cat-film", "portrait-film", "garden-film"] as const) {
    const models = new Map();
    for (const file of new Set(modelsOf(id))) {
      models.set(file, await importModel(file));
    }
    const film = buildReadyScene(id, models);
    const used = new Set(film.film.shots.map(({ cameraId }) => cameraId));
    assert.deepEqual(used, new Set(camerasOf(film)), id);
    assert.ok(film.film.shots.length >= 3);
    for (let time = 0; time < durationOf(film.film.shots); time += 0.5) {
      const { position, focus } = filmPose(film, time);
      assert.ok(position.y > 0.2 && Number.isFinite(focus), `${id} at ${time}`);
    }
  }
});

test("a camera on a moving object moves with it", () => {
  resetScene(createRiverRunScene());
  const camera = createCamera();
  useScene.setState(insertObject(scene(), camera, "skimmer"));
  const [a, b] = [poseAt(camera.id, 0), poseAt(camera.id, 1)];
  assert.ok(a.position.distanceTo(b.position) > 0.1);
});
