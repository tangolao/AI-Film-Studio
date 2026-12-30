import { useSyncExternalStore } from "react";
import type { ObjectId } from "../scene/types";
import { usePlayback } from "../store/usePlaybackStore";
import { useScene } from "../store/useSceneStore";
import { isMovedByTimeline } from "./actions";

function subscribe(onChange: () => void) {
  const stops = [usePlayback.subscribe(onChange), useScene.subscribe(onChange)];
  return () => stops.forEach((stop) => stop());
}

/** True while a motion clip decides where the object is. */
export function useIsMoved(id: ObjectId | null) {
  return useSyncExternalStore(
    subscribe,
    () => id !== null && isMovedByTimeline(id),
  );
}
