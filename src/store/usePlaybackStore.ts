import { create } from "zustand";
import { playSpan } from "../sequence/time";
import { useScene } from "./useSceneStore";
import {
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
    const { playbackSpeed, loop } = useTimeline.getState();
    const next = time + delta * playbackSpeed;
    const span = playSpan(useScene.getState());
    // A part that plays on its own can be outside of the range.
    const end = stopAt ?? span.end;
    if (next < end) set({ time: next });
    else if (loop && stopAt === null && span.end > span.start) {
      set({ time: span.start + ((next - end) % (span.end - span.start)) });
    } else set({ time: end, playing: false });
  },
}));

/** The index of the shot at the playhead. */
export function useShotIndex() {
  useShots();
  return usePlayback((state) => currentShotIndex(state.time));
}
