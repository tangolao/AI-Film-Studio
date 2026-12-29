import { create } from "zustand";
import {
  currentDuration,
  currentShotIndex,
  useShots,
  useTimeline,
} from "./useTimelineStore";

type PlaybackStore = {
  time: number;
  playing: boolean;
  /** Playback of one part of the film ends here. */
  stopAt: number | null;
  update: (patch: Partial<Pick<PlaybackStore, "time" | "playing" | "stopAt">>) => void;
  tick: (delta: number) => void;
};

// Playback state only. It is never saved and never part of the history.
export const usePlayback = create<PlaybackStore>((set, get) => ({
  time: 0,
  playing: false,
  stopAt: null,
  // Every other start or stop plays to the end of the film again.
  update: (patch) => set({ stopAt: null, ...patch }),
  tick: (delta) => {
    const { time, playing, stopAt } = get();
    if (!playing) return;
    const next = time + delta * useTimeline.getState().playbackSpeed;
    const end = Math.min(currentDuration(), stopAt ?? Infinity);
    set({ time: Math.min(end, next), playing: next < end });
  },
}));

/** The index of the shot at the playhead. */
export function useShotIndex() {
  useShots();
  return usePlayback((state) => currentShotIndex(state.time));
}
