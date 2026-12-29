import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { beginGesture, endGesture } from "../src/history/history";
import { createAutosave } from "../src/project/autosave";
import { readLiveProject } from "../src/project/liveProject";
import {
  deleteProject,
  duplicateProject,
  flushChanges,
  hasUnsavedChanges,
  importProject,
  newProject,
  openProject,
  renameProject,
  saveProject,
  saveProjectAs,
  startSession,
} from "../src/project/session";
import { createProject } from "../src/project/templates";
import type { Project } from "../src/project/types";
import { activeId, addPrimitive, setTransformValue } from "../src/scene/actions";
import { useHistory } from "../src/store/useHistoryStore";
import { usePlayback } from "../src/store/usePlaybackStore";
import { usePreferences } from "../src/store/usePreferencesStore";
import { useProject } from "../src/store/useProjectStore";
import { useScene } from "../src/store/useSceneStore";
import { useUi } from "../src/store/useUiStore";
import { MemoryStorage } from "./support/helpers";

let storage: MemoryStorage;

const project = () => useProject.getState();
const objectCount = () => Object.keys(useScene.getState().objects).length;
const stored = (id: string) => storage.projects.get(id)?.data as Project;

/** Waits until running saves are finished. */
async function settle() {
  for (let count = 0; count < 20; count += 1) await Promise.resolve();
  await new Promise((resolve) => setImmediate(resolve));
}

function answerNext(action: string | null) {
  const { question } = useUi.getState();
  assert.ok(question, "A question must be open");
  question.answer(action ? { action, text: "" } : null);
}

beforeEach(async () => {
  mock.timers.reset();
  usePreferences.getState().setLastProjectId(null);
  storage = new MemoryStorage();
  await startSession(storage);
});

test("the first visit creates and saves the demo", () => {
  assert.equal(project().name, "River Run");
  assert.equal(project().status, "saved");
  assert.equal(storage.projects.size, 1);
  assert.ok(useScene.getState().objects.skimmer);
});

test("autosave waits, saves once, and ignores playback", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  const count = storage.saveCount;
  addPrimitive("cube");
  addPrimitive("sphere");
  assert.equal(project().status, "unsaved");
  await settle();
  assert.equal(storage.saveCount, count);

  mock.timers.tick(1000);
  await settle();
  assert.equal(storage.saveCount, count + 1);
  assert.equal(project().status, "saved");
  assert.equal(Object.keys(stored(project().id).scene.objects).length, 3);

  usePlayback.getState().update({ playing: true });
  for (let frame = 0; frame < 100; frame += 1) {
    usePlayback.getState().tick(1 / 60);
  }
  usePlayback.getState().update({ playing: false });
  mock.timers.tick(60_000);
  await settle();
  assert.equal(storage.saveCount, count + 1);
  assert.equal(hasUnsavedChanges(), false);
});

test("autosave does not run in the middle of a drag", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  addPrimitive("cube");
  await saveProject();
  const count = storage.saveCount;
  beginGesture("Move Cube");
  setTransformValue(activeId() as string, "position", [9, 0, 0]);
  mock.timers.tick(20_000);
  await settle();
  assert.equal(storage.saveCount, count);
  endGesture();
  mock.timers.tick(1000);
  await settle();
  assert.equal(storage.saveCount, count + 1);
});

test("the last project opens again after a reload", async () => {
  addPrimitive("cube");
  await saveProject();
  const { id } = project();
  await newProject("empty", "Second");
  assert.equal(objectCount(), 0);
  await openProject(id);
  assert.equal(objectCount(), 2);
  assert.equal(useHistory.getState().entries.length, 0);

  useScene.setState({ objects: {}, rootIds: [] });
  await startSession(storage);
  assert.equal(project().id, id);
  assert.equal(objectCount(), 2);
});

test("a failed save keeps the changes and tries again", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  storage.failure = new DOMException("full", "QuotaExceededError");
  addPrimitive("cube");
  mock.timers.tick(1000);
  await settle();
  assert.equal(project().status, "failed");
  assert.match(project().problem ?? "", /no storage space/);
  assert.equal(hasUnsavedChanges(), true);

  storage.failure = null;
  mock.timers.tick(5000);
  await settle();
  assert.equal(project().status, "saved");
  assert.equal(Object.keys(stored(project().id).scene.objects).length, 2);
});

test("a project that cannot be saved is not replaced without asking", async () => {
  addPrimitive("cube");
  storage.failure = new Error("No database");
  const opening = newProject("empty", "Other");
  await settle();
  answerNext(null);
  await opening;
  assert.equal(project().name, "River Run");
  assert.equal(objectCount(), 2);
});

test("the studio starts without storage", async () => {
  storage.failure = new Error("Storage is blocked");
  await startSession(storage);
  assert.equal(project().name, "River Run");
  assert.equal(project().status, "failed");
  assert.equal(hasUnsavedChanges(), true);
});

test("damaged data is replaced by the last good backup", async () => {
  addPrimitive("cube");
  await saveProject();
  addPrimitive("sphere");
  await saveProject();
  const { id } = project();
  const damaged = { broken: true };
  storage.projects.set(id, { saveId: "bad", data: damaged });

  await startSession(storage);
  assert.equal(project().id, id);
  assert.equal(project().status, "saved");
  assert.ok(useScene.getState().objects.skimmer);
  assert.deepEqual(
    storage.saved.find((item) => item.reason === "damaged")?.data,
    damaged,
  );
  // Editing continues, and the damaged data is still there.
  addPrimitive("cone");
  await saveProject();
  assert.equal(project().status, "saved");
  assert.ok(storage.saved.some((item) => item.reason === "damaged"));
});

test("damaged data without a backup is never overwritten", async () => {
  const { id } = project();
  storage.projects.set(id, { saveId: "bad", data: { broken: true } });
  storage.saved = [];
  await startSession(storage);
  assert.notEqual(project().id, id);
  addPrimitive("cube");
  await saveProject();
  assert.deepEqual(storage.projects.get(id)?.data, { broken: true });
});

test("a save from another tab is not overwritten", async () => {
  const { id } = project();
  const other = { ...stored(id), name: "From another tab" };
  await storage.save(other, storage.projects.get(id)?.saveId ?? null);

  addPrimitive("cube");
  await saveProject();
  assert.equal(project().status, "failed");
  assert.equal(stored(id).name, "From another tab");

  answerNext("copy");
  await settle();
  assert.notEqual(project().id, id);
  assert.equal(project().status, "saved");
  assert.equal(objectCount(), 2);
  assert.equal(stored(id).name, "From another tab");
});

test("projects can be renamed, copied, saved as, and deleted", async () => {
  const { id } = project();
  await renameProject(id, "My film");
  assert.equal(stored(id).name, "My film");

  await duplicateProject(id);
  const copy = project().projects.find((item) => item.name === "My film copy");
  assert.ok(copy);
  await renameProject(copy.id, "Copy");
  assert.equal(stored(copy.id).name, "Copy");
  assert.equal(project().id, id);

  addPrimitive("cube");
  await saveProjectAs("Version 2");
  assert.notEqual(project().id, id);
  assert.equal(Object.keys(stored(id).scene.objects).length, 1);
  assert.equal(Object.keys(stored(project().id).scene.objects).length, 2);

  const open = project().id;
  await deleteProject(open);
  assert.equal(storage.projects.has(open), false);
  assert.notEqual(project().id, open);
  assert.equal(project().status, "saved");
});

test("an import keeps object IDs and never replaces a project", async () => {
  addPrimitive("cube");
  await saveProject();
  const { id } = project();
  const content = JSON.stringify(readLiveProject());
  addPrimitive("sphere");
  await saveProject();

  assert.equal(await importProject(content), true);
  assert.notEqual(project().id, id);
  assert.deepEqual(
    Object.keys(useScene.getState().objects).sort(),
    Object.keys(JSON.parse(content).scene.objects).sort(),
  );
  assert.equal(Object.keys(stored(id).scene.objects).length, 3);

  // A project that is not stored yet keeps its own ID.
  const fresh = createProject("empty", "Fresh");
  await importProject(JSON.stringify(fresh));
  assert.equal(project().id, fresh.id);
});

test("a refused import does not change the open project", async () => {
  const { id } = project();
  const importing = importProject('{"format":"something-else"}');
  await settle();
  answerNext(null);
  assert.equal(await importing, false);
  assert.equal(project().id, id);
});

test("changes are saved when the page is hidden", async () => {
  const count = storage.saveCount;
  addPrimitive("cube");
  flushChanges();
  await settle();
  assert.equal(storage.saveCount, count + 1);
});

test("a change during a save is saved afterwards", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  let finish = () => {};
  const saved: number[] = [];
  let value = 1;
  const autosave = createAutosave({
    save: () => {
      saved.push(value);
      return new Promise((resolve) => (finish = resolve));
    },
  });
  autosave.changed();
  mock.timers.tick(1000);
  value = 2;
  autosave.changed();
  mock.timers.tick(1000);
  await settle();
  assert.deepEqual(saved, [1], "two saves never run at the same time");
  finish();
  await settle();
  assert.deepEqual(saved, [1, 2]);
  finish();
});

test("autosave also runs while changes keep coming", async () => {
  mock.timers.enable({ apis: ["setTimeout", "Date"] });
  let count = 0;
  const autosave = createAutosave({
    save: async () => {
      count += 1;
    },
  });
  for (let time = 0; time < 12_000; time += 500) {
    autosave.changed();
    mock.timers.tick(500);
    await settle();
  }
  assert.equal(count, 1);
});
