import { create } from "zustand";
import { filmDuration } from "../sequence/time";
import { shotIndexAt } from "../timeline/timeline";
import { useScene } from "./useSceneStore";

type TimelineStore = {
  playbackSpeed: number;
  loop: boolean;
  setPlaybackSpeed: (speed: number) => void;
  setLoop: (loop: boolean) => void;
};

// Saved with the project. The shots are in the scene, so they have undo. The
// current time is in usePlaybackStore.
export const useTimeline = create<TimelineStore>((set) => ({
  playbackSpeed: 1,
  loop: false,
  setPlaybackSpeed: (playbackSpeed) => set({ playbackSpeed }),
  setLoop: (loop) => set({ loop }),
}));

export function currentShots() {
  return useScene.getState().film.shots;
}

export function useShots() {
  return useScene((state) => state.film.shots);
}

export function currentDuration() {
  return filmDuration(useScene.getState());
}

export function currentShotIndex(time: number) {
  return shotIndexAt(currentShots(), time);
}
