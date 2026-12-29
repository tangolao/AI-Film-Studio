import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import {
  beginGesture,
  canRedo,
  canUndo,
  endGesture,
  goToHistory,
  redo,
  setHistoryLimit,
  undo,
} from "../src/history/history";
import {
  activeId,
  addPrimitive,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  renameObject,
  reparent,
  resetTransforms,
  select,
  selectedIds,
  setEnvironment,
  setLocked,
  setTransforms,
  setTransformValue,
  setVisible,
  unparentSelection,
} from "../src/scene/actions";
import type { Transform } from "../src/scene/types";
import { useEditor } from "../src/store/useEditorStore";
import { useHistory } from "../src/store/useHistoryStore";
import { usePlayback } from "../src/store/usePlaybackStore";
import { setMaterialValues } from "../src/materials/actions";
import { useScene } from "../src/store/useSceneStore";
import { assertValidTree, objectNamed, resetScene } from "./support/helpers";

function sceneText() {
  const { objects, rootIds, environment } = useScene.getState();
  // Sorted keys, because the order of the object map has no meaning.
  const sorted = Object.keys(objects).sort().map((id) => objects[id]);
  return JSON.stringify([sorted, rootIds, environment]);
}

function labels() {
  return useHistory.getState().entries.map((entry) => entry.label);
}

function at(x: number): Transform {
  return { position: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
}

beforeEach(() => {
  mock.timers.reset();
  setHistoryLimit(100);
  resetScene();
});

const shapePart = (objectId: string) => ({
  objectId,
  part: "material:0" as const,
});

test("every scene edit can be undone and redone", () => {
  addPrimitive("cube");
  addPrimitive("sphere");
  const cube = objectNamed("Cube").id;
  const sphere = objectNamed("Sphere").id;

  const edits: Record<string, () => void> = {
    create: () => addPrimitive("cone"),
    duplicate: () => duplicateSelection(),
    rename: () => renameObject(cube, "Hero"),
    move: () => setTransformValue(cube, "position", [1, 2, 3]),
    rotate: () => setTransformValue(cube, "rotation", [0, 1, 0]),
    scale: () => setTransformValue(cube, "scale", [2, 2, 2]),
    "move two objects": () =>
      setTransforms(
        new Map([
          [cube, at(4)],
          [sphere, at(5)],
        ]),
      ),
    "reset transform": () => resetTransforms(),
    material: () => setMaterialValues(shapePart(cube), null, { color: "#ff0000" }),
    hide: () => setVisible([cube], false),
    lock: () => setLocked([sphere], true),
    unlock: () => setLocked([sphere], false),
    group: () => {
      select([cube, sphere]);
      groupSelection();
    },
    unparent: () => {
      select([cube]);
      unparentSelection();
    },
    parent: () => void reparent([cube], "skimmer"),
    environment: () => setEnvironment({ altitude: 1.7 }),
    delete: () => {
      select([sphere]);
      deleteSelection();
    },
  };

  for (const [name, run] of Object.entries(edits)) {
    if (name === "duplicate" || name === "reset transform") select([cube]);
    const count = useHistory.getState().entries.length;
    const before = sceneText();
    run();
    const after = sceneText();
    assert.notEqual(after, before, `${name} must change the scene`);
    assert.equal(useHistory.getState().entries.length, count + 1, name);
    undo();
    assert.equal(sceneText(), before, `undo ${name}`);
    redo();
    assert.equal(sceneText(), after, `redo ${name}`);
    assertValidTree(useScene.getState());
  }

  const end = sceneText();
  goToHistory(0);
  assert.deepEqual(Object.keys(useScene.getState().objects), ["skimmer"]);
  goToHistory(useHistory.getState().entries.length);
  assert.equal(sceneText(), end);
});

test("undo brings back a deleted object and its selection", () => {
  addPrimitive("cube");
  const id = activeId() as string;
  deleteSelection();
  assert.deepEqual(selectedIds(), []);
  undo();
  assert.deepEqual(selectedIds(), [id]);
  undo();
  assert.deepEqual(selectedIds(), []);
});

test("a new edit clears the redo steps", () => {
  addPrimitive("cube");
  addPrimitive("sphere");
  undo();
  assert.equal(canRedo(), true);
  addPrimitive("cone");
  assert.equal(canRedo(), false);
  assert.deepEqual(labels(), ["Add Cube", "Add Cone"]);
});

test("undo and redo do nothing at the ends", () => {
  assert.equal(canUndo(), false);
  const before = sceneText();
  undo();
  redo();
  assert.equal(sceneText(), before);
});

test("a drag becomes one step", () => {
  addPrimitive("cube");
  const id = activeId() as string;
  const before = sceneText();
  beginGesture("Move Cube");
  for (let step = 1; step <= 200; step += 1) {
    setTransforms(new Map([[id, at(step)]]));
  }
  assert.equal(canUndo(), false, "undo is off during a drag");
  endGesture();
  assert.deepEqual(labels(), ["Add Cube", "Move Cube"]);
  undo();
  assert.equal(sceneText(), before);
});

test("a drag without a change leaves no step", () => {
  addPrimitive("cube");
  const id = activeId() as string;
  const { transform } = objectNamed("Cube");
  beginGesture("Move Cube");
  setTransforms(new Map([[id, at(9)]]));
  setTransforms(new Map([[id, transform]]));
  endGesture();
  assert.deepEqual(labels(), ["Add Cube"]);
});

test("quick changes to one value join, slow ones do not", () => {
  mock.timers.enable({ apis: ["Date"], now: 1000 });
  addPrimitive("cube");
  const id = activeId() as string;
  setMaterialValues(shapePart(id), null, { roughness: 0.1 });
  mock.timers.tick(500);
  setMaterialValues(shapePart(id), null, { roughness: 0.2 });
  mock.timers.tick(500);
  setMaterialValues(shapePart(id), null, { roughness: 0.3 });
  assert.equal(labels().length, 2);
  // Another value is another step.
  setMaterialValues(shapePart(id), null, { metalness: 0.5 });
  assert.equal(labels().length, 3);
  mock.timers.tick(5000);
  setMaterialValues(shapePart(id), null, { metalness: 0.6 });
  assert.equal(labels().length, 4);
});

test("the history keeps the newest steps up to the limit", () => {
  setHistoryLimit(3);
  for (let count = 0; count < 5; count += 1) addPrimitive("cube");
  assert.deepEqual(labels(), ["Add Cube 3", "Add Cube 4", "Add Cube 5"]);
  goToHistory(0);
  assert.equal(Object.keys(useScene.getState().objects).length, 3);
  // Steps that can still be redone are not removed.
  setHistoryLimit(1);
  assert.equal(labels().length, 3);
});

test("selection, view, and playback are not in the history", () => {
  select(["skimmer"]);
  useEditor.getState().update({ view: "top", tool: "rotate" });
  usePlayback.getState().update({ playing: true });
  usePlayback.getState().tick(0.5);
  assert.equal(usePlayback.getState().time, 0.5);
  assert.deepEqual(labels(), []);
});

test("an edit that changes nothing leaves no step", () => {
  addPrimitive("cube");
  setVisible([activeId() as string], true);
  renameObject(activeId() as string, "Cube");
  assert.deepEqual(labels(), ["Add Cube"]);
});
