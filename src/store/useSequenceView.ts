import { create } from "zustand";

/*
 * How the user works in the timeline: zoom, selection, and open rows. Nothing
 * here is saved with the project or part of the undo steps.
 */

export const rowSizes = ["small", "medium", "large"] as const;
export type RowSize = (typeof rowSizes)[number];

/** The end of a motion clip that the user edits in the 3D view. */
export type MotionHandle = { clipId: string; end: "from" | "to" };

/** What a running drag shows. */
export type DragFeedback = {
  /** The line that an edge snaps to. */
  snapFrame: number | null;
  /** The track under the pointer, when clips can move there. */
  targetId: string | null;
  /** The pointer is over a track that cannot take the clips. */
  isInvalid: boolean;
  text: string;
  /** Where a track would go, in pixels from the first row. */
  dropY: number | null;
  /** The selection box, in pixels from the first row and the first frame. */
  box: { x: number; y: number; width: number; height: number } | null;
};

type SequenceView = {
  /** Pixels for each frame. */
  zoom: number;
  rowSize: RowSize;
  snap: boolean;
  /** Scrolls along with the playhead during playback. */
  follow: boolean;
  /** Shows the paths of motion clips in the 3D view. */
  showPaths: boolean;
  /** Closed groups and small tracks. */
  closedIds: string[];
  clipIds: string[];
  trackId: string | null;
  markerId: string | null;
  shotId: string | null;
  handle: MotionHandle | null;
  /** The last click was in the timeline, so its shortcuts come first. */
  hasFocus: boolean;
  drag: DragFeedback | null;
  update: (patch: Partial<Omit<SequenceView, "update">>) => void;
};

export const zoomLimits = { min: 0.02, max: 40 };

export const useSequenceView = create<SequenceView>((set) => ({
  zoom: 4,
  rowSize: "medium",
  snap: true,
  follow: true,
  showPaths: true,
  closedIds: [],
  clipIds: [],
  trackId: null,
  markerId: null,
  shotId: null,
  handle: null,
  hasFocus: false,
  drag: null,
  update: (patch) => set(patch),
}));

export const noTimelineSelection = {
  clipIds: [],
  trackId: null,
  markerId: null,
  shotId: null,
  handle: null,
};

export const noFeedback: DragFeedback = {
  snapFrame: null,
  targetId: null,
  isInvalid: false,
  text: "",
  dropY: null,
  box: null,
};

/** The timeline component fills this in. */
export const timelineRuntime: {
  /** The element that scrolls. */
  element: HTMLElement | null;
  /** The width of the track names. */
  header: number;
  /** The height of the ruler. */
  head: number;
  /** The visible width of the clips in pixels. */
  width: () => number;
  scrollTo: ((frame: number, place?: "start" | "center") => void) | null;
} = { element: null, header: 0, head: 0, width: () => 800, scrollTo: null };
