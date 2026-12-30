import { pickScene } from "../scene/snapshot";
import { select, selectedIds } from "../scene/selection";
import type { ObjectId, SceneData } from "../scene/types";
import { useHistory } from "../store/useHistoryStore";
import { usePreferences } from "../store/usePreferencesStore";
import { useScene } from "../store/useSceneStore";
import { emptyHistory, recordEntry, trimHistory } from "./core";
import type { Snapshot } from "./types";

/*
 * Connects the history with the live scene. Every change to the scene must go
 * through `edit`, so nothing can change without an undo step.
 */

let nextId = 1;

function takeSnapshot(): Snapshot {
  return { scene: pickScene(useScene.getState()), selectedIds: selectedIds() };
}

function showSnapshot({ scene, selectedIds: ids }: Snapshot) {
  useScene.setState(scene);
  select(ids);
}

function record(label: string, before: Snapshot, mergeKey: string | null) {
  const { entries, position } = useHistory.getState();
  const entry = {
    id: nextId,
    label,
    mergeKey,
    changedAt: Date.now(),
    before,
    after: takeSnapshot(),
  };
  nextId += 1;
  useHistory.setState(
    recordEntry(
      { entries, position },
      entry,
      usePreferences.getState().historyLimit,
    ),
  );
}

type EditOptions = {
  /** The new selection. Without it, the selection stays the same. */
  selection?: ObjectId[];
  mergeKey?: string;
};

/** Changes the scene and records one undo step. */
export function edit(
  label: string,
  scene: SceneData,
  { selection, mergeKey }: EditOptions = {},
) {
  const before = takeSnapshot();
  useScene.setState(scene);
  if (selection) select(selection);
  // A running gesture records everything as one step at the end.
  if (!useHistory.getState().gesture) record(label, before, mergeKey ?? null);
}

/** Starts a drag. All edits until `endGesture` become one undo step. */
export function beginGesture(label: string) {
  endGesture();
  useHistory.setState({ gesture: { label, before: takeSnapshot() } });
}

export function endGesture() {
  const { gesture } = useHistory.getState();
  if (!gesture) return;
  useHistory.setState({ gesture: null });
  record(gesture.label, gesture.before, null);
}

/** Stops a drag and goes back to how everything was before it. */
export function cancelGesture() {
  const { gesture } = useHistory.getState();
  if (!gesture) return;
  showSnapshot(gesture.before);
  useHistory.setState({ gesture: null });
}

export function canUndo() {
  const { position, gesture } = useHistory.getState();
  return position > 0 && !gesture;
}

export function canRedo() {
  const { entries, position, gesture } = useHistory.getState();
  return position < entries.length && !gesture;
}

/** Moves to any point in the history. Zero is the state before all entries. */
export function goToHistory(position: number) {
  const { entries, position: current, gesture } = useHistory.getState();
  if (gesture || position === current) return;
  if (position < 0 || position > entries.length) return;

  showSnapshot(
    position < current ? entries[position].before : entries[position - 1].after,
  );
  useHistory.setState({ position });
}

export function undo() {
  goToHistory(useHistory.getState().position - 1);
}

export function redo() {
  goToHistory(useHistory.getState().position + 1);
}

/** Forgets all steps, for example after another project opens. */
export function clearHistory() {
  useHistory.setState({ ...emptyHistory, gesture: null });
}

export function setHistoryLimit(limit: number) {
  usePreferences.getState().setHistoryLimit(limit);
  const { entries, position } = useHistory.getState();
  useHistory.setState(trimHistory({ entries, position }, limit));
}
