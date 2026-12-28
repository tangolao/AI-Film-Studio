import { useStudio } from "../store/useStudioStore";
import { duration, seconds, shotAt, shots } from "../types/studio";

const STEP = 0.1;

export function togglePlayback() {
  const { playing, time, update } = useStudio.getState();
  update({ playing: !playing, time: time >= duration ? 0 : time });
}

export function goToStart() {
  useStudio.getState().update({ time: 0, playing: false });
}

/** Moves to the start of a shot and returns the camera to its preset. */
export function goToShot(index: number, play = false) {
  useStudio
    .getState()
    .update({ time: index * seconds, playing: play, reset: Date.now() });
}

export function goToPreviousShot() {
  const { time } = useStudio.getState();
  const shot = shotAt(time);
  // Go to the start of this shot first, like most video editors do.
  const isAtStart = time - shot * seconds < STEP;
  goToShot(isAtStart ? Math.max(0, shot - 1) : shot);
}

export function goToNextShot() {
  goToShot(Math.min(shots.length - 1, shotAt(useStudio.getState().time) + 1));
}

export function stepTime(direction: 1 | -1) {
  const { time, update } = useStudio.getState();
  const next = Math.round((time + direction * STEP) * 100) / 100;
  update({ time: Math.min(duration, Math.max(0, next)), playing: false });
}

/** Formats seconds as minutes, seconds, and hundredths: 00:05.00 */
export function formatTime(time: number) {
  const hundredths = Math.floor(time * 100 + 0.001);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(hundredths / 6000))}:${pad(Math.floor(hundredths / 100) % 60)}.${pad(hundredths % 100)}`;
}
