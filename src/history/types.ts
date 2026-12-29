import type { ObjectId, SceneData } from "../scene/types";

/** The scene and the selection at one moment. */
export type Snapshot = { scene: SceneData; selectedIds: ObjectId[] };

export type HistoryEntry = {
  id: number;
  label: string;
  /** Changes with the same key join one entry when they come quickly. */
  mergeKey: string | null;
  /** The time of the last change, in milliseconds. */
  changedAt: number;
  before: Snapshot;
  after: Snapshot;
};

/**
 * Entries before `position` are applied. Entries from `position` on were undone
 * and can be redone.
 */
export type HistoryState = {
  entries: HistoryEntry[];
  position: number;
};
