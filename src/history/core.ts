import type { SceneData } from "../scene/types";
import type { HistoryEntry, HistoryState } from "./types";

/*
 * Pure history logic. Snapshots share all unchanged objects, so an entry only
 * needs memory for the objects that changed.
 */

export const MERGE_TIME = 1000;

export const emptyHistory: HistoryState = { entries: [], position: 0 };

function isSameList<T>(a: Record<string, T>, b: Record<string, T>) {
  if (a === b) return true;
  const ids = Object.keys(a);
  return (
    ids.length === Object.keys(b).length &&
    ids.every(
      (id) =>
        a[id] === b[id] || JSON.stringify(a[id]) === JSON.stringify(b[id]),
    )
  );
}

/** Compares two scenes. Unchanged objects are the same object in memory. */
export function isSameScene(a: SceneData, b: SceneData): boolean {
  if (a === b) return true;
  if (JSON.stringify(a.rootIds) !== JSON.stringify(b.rootIds)) return false;
  if (JSON.stringify(a.environment) !== JSON.stringify(b.environment)) {
    return false;
  }
  if (a.film !== b.film && JSON.stringify(a.film) !== JSON.stringify(b.film)) {
    return false;
  }
  if (
    a.sequence !== b.sequence &&
    JSON.stringify(a.sequence) !== JSON.stringify(b.sequence)
  ) {
    return false;
  }
  if (JSON.stringify(a.render) !== JSON.stringify(b.render)) return false;
  return isSameList(a.objects, b.objects) && isSameList(a.materials, b.materials);
}

/** Removes the oldest entries when there are too many. */
export function trimHistory(
  { entries, position }: HistoryState,
  limit: number,
): HistoryState {
  const extra = Math.max(0, entries.length - limit);
  // Never remove an entry that can still be redone.
  const removed = Math.min(extra, position);
  return { entries: entries.slice(removed), position: position - removed };
}

/** Adds an entry after the current position and clears the redo entries. */
export function recordEntry(
  { entries, position }: HistoryState,
  entry: HistoryEntry,
  limit: number,
): HistoryState {
  if (isSameScene(entry.before.scene, entry.after.scene)) {
    return { entries, position };
  }

  const applied = entries.slice(0, position);
  const last = applied.at(-1);
  const canMerge =
    last &&
    position === entries.length &&
    entry.mergeKey !== null &&
    last.mergeKey === entry.mergeKey &&
    entry.changedAt - last.changedAt < MERGE_TIME;

  if (canMerge) {
    applied.pop();
    // A slider that went back to its old value leaves nothing to undo.
    if (!isSameScene(last.before.scene, entry.after.scene)) {
      applied.push({ ...entry, id: last.id, before: last.before });
    }
  } else {
    applied.push(entry);
  }
  return trimHistory({ entries: applied, position: applied.length }, limit);
}
