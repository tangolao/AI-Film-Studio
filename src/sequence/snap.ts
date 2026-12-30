import type { SceneData } from "../scene/types";
import { shotStart } from "../timeline/timeline";
import { clipEnd } from "./evaluate";
import { filmFrames, toFrame } from "./time";

/** The first frame of each shot, and the end of the last one. */
export function cutFrames({ film, sequence }: SceneData): number[] {
  return Array.from({ length: film.shots.length + 1 }, (_, index) =>
    toFrame(shotStart(film.shots, index), sequence.fps),
  );
}

/** Every frame that an edge can snap to, without the clips that move. */
export function snapFrames(
  scene: SceneData,
  playhead: number | null,
  movingIds: ReadonlySet<string> = new Set(),
): number[] {
  const { tracks, markers, range } = scene.sequence;
  return [
    ...new Set([
      0,
      filmFrames(scene),
      ...(playhead === null ? [] : [playhead]),
      ...(range ? [range.start, range.end] : []),
      ...cutFrames(scene),
      ...markers.flatMap(({ id, frame }) => (movingIds.has(id) ? [] : [frame])),
      ...tracks.flatMap(({ clips }) =>
        clips.flatMap((clip) =>
          movingIds.has(clip.id) ? [] : [clip.start, clipEnd(clip)],
        ),
      ),
    ]),
  ].sort((a, b) => a - b);
}

export type Snap = {
  /** How far to move, in whole frames. */
  change: number;
  /** The frame that an edge snapped to, or null. */
  at: number | null;
};

/**
 * Moves edges to the closest snap frame. The distance is in frames, so the
 * caller turns a distance on the screen into frames with the zoom.
 */
export function snapEdges(
  edges: number[],
  change: number,
  frames: number[],
  distance: number,
): Snap {
  let best: Snap = { change: Math.round(change), at: null };
  let closest = distance;
  for (const edge of edges) {
    for (const frame of frames) {
      const gap = Math.abs(edge + change - frame);
      if (gap <= closest) {
        // Of two frames at the same distance, the first one wins.
        if (gap === closest && best.at !== null) continue;
        closest = gap;
        best = { change: frame - edge, at: frame };
      }
    }
  }
  return best;
}
