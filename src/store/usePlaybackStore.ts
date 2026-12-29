import { create } from "zustand";
import {
  currentDuration,
  currentShotIndex,
  useTimeline,
} from "./useTimelineStore";

type PlaybackStore = {
  time: number;
  playing: boolean;
  update: (patch: Partial<Pick<PlaybackStore, "time" | "playing">>) => void;
  tick: (delta: number) => void;
};

// Playback state only. It is never saved and never part of the history.
export const usePlayback = create<PlaybackStore>((set, get) => ({
  time: 0,
  playing: false,
  update: (patch) => set(patch),
  tick: (delta) => {
    const { time, playing } = get();
    if (!playing) return;
    const next = time + delta * useTimeline.getState().playbackSpeed;
    const end = currentDuration();
    set({ time: Math.min(end, next), playing: next < end });
  },
}));

/** The index of the shot at the playhead. */
export function useShotIndex() {
  // The shots only change together with the whole project.
  useTimeline((state) => state.shots);
  return usePlayback((state) => currentShotIndex(state.time));
}
