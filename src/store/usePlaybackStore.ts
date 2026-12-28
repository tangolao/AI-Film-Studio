import { create } from "zustand";
import { duration } from "../types/studio";

type PlaybackStore = {
  time: number;
  playing: boolean;
  speed: number;
  update: (
    patch: Partial<Pick<PlaybackStore, "time" | "playing" | "speed">>,
  ) => void;
  tick: (delta: number) => void;
};

// Playback state only. Scene objects are in useSceneStore.
export const usePlayback = create<PlaybackStore>((set, get) => ({
  time: 0,
  playing: false,
  speed: 1,
  update: (patch) => set(patch),
  tick: (delta) => {
    const { time, playing, speed } = get();
    if (!playing) return;
    const next = time + delta * speed;
    set({ time: Math.min(duration, next), playing: next < duration });
  },
}));
