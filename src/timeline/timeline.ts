import type { Shot } from "../cinema/types";

export function durationOf(shots: Shot[]) {
  return shots.reduce((total, shot) => total + shot.duration, 0);
}

export function shotStart(shots: Shot[], index: number) {
  return durationOf(shots.slice(0, index));
}

/** Finds the shot at a time. The end of the timeline is in the last shot. */
export function shotIndexAt(shots: Shot[], time: number) {
  let end = 0;
  for (const [index, shot] of shots.entries()) {
    end += shot.duration;
    if (time < end) return index;
  }
  return shots.length - 1;
}
