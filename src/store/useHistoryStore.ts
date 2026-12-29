import { create } from "zustand";
import { emptyHistory } from "../history/core";
import type { HistoryState, Snapshot } from "../history/types";

type HistoryStore = HistoryState & {
  /** The start of a gizmo or slider drag that is still running. */
  gesture: { label: string; before: Snapshot } | null;
};

/** The history of this session. It is not saved with the project. */
export const useHistory = create<HistoryStore>(() => ({
  ...emptyHistory,
  gesture: null,
}));
