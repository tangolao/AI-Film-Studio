import { create } from "zustand";
import { durationOf, shotIndexAt } from "../timeline/timeline";
import { useScene } from "./useSceneStore";

type TimelineStore = {
  playbackSpeed: number;
  setPlaybackSpeed: (speed: number) => void;
};

// Saved with the project. The shots are in the scene, so they have undo. The
// current time is in usePlaybackStore.
export const useTimeline = create<TimelineStore>((set) => ({
  playbackSpeed: 1,
  setPlaybackSpeed: (playbackSpeed) => set({ playbackSpeed }),
}));

export function currentShots() {
  return useScene.getState().film.shots;
}

export function useShots() {
  return useScene((state) => state.film.shots);
}

export function currentDuration() {
  return durationOf(currentShots());
}

export function currentShotIndex(time: number) {
  return shotIndexAt(currentShots(), time);
}
