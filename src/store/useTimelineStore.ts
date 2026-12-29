import { create } from "zustand";
import { durationOf, shotIndexAt } from "../timeline/timeline";
import { defaultShots, type Shot } from "../types/studio";

type TimelineStore = {
  shots: Shot[];
  playbackSpeed: number;
  setPlaybackSpeed: (speed: number) => void;
};

// Saved with the project. The current time is in usePlaybackStore.
export const useTimeline = create<TimelineStore>((set) => ({
  shots: defaultShots,
  playbackSpeed: 1,
  setPlaybackSpeed: (playbackSpeed) => set({ playbackSpeed }),
}));

export function currentDuration() {
  return durationOf(useTimeline.getState().shots);
}

export function currentShotIndex(time: number) {
  return shotIndexAt(useTimeline.getState().shots, time);
}
