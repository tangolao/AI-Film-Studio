import { clipProblem, trackProblem } from "../../sequence/problems";
import type { Clip, Track } from "../../sequence/types";
import { useAssets } from "../../store/useAssetStore";
import { useScene } from "../../store/useSceneStore";

/** The reason why a clip has no effect, or null. */
export function useClipProblem(track: Track, clip: Clip) {
  const records = useAssets((state) => state.records);
  return useScene((scene) =>
    clipProblem(scene, track, clip, (id) => records[id]),
  );
}

export function useTrackProblem(track: Track) {
  return useScene((scene) => trackProblem(scene, track));
}
