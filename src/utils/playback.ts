import { useEditor } from "../store/useEditorStore";
import { usePlayback } from "../store/usePlaybackStore";
import { duration, seconds, shotAt, shots } from "../types/studio";

const STEP = 0.1;

export function togglePlayback() {
  const { playing, time, update } = usePlayback.getState();
  update({ playing: !playing, time: time >= duration ? 0 : time });
}

export function goToStart() {
  usePlayback.getState().update({ time: 0, playing: false });
}

/** Returns to the perspective camera of the current shot. */
export function resetCamera() {
  const { cameraReset, update } = useEditor.getState();
  update({ view: "perspective", cameraReset: cameraReset + 1 });
}

/** Moves to the start of a shot and returns the camera to its preset. */
export function goToShot(index: number, play = false) {
  usePlayback.getState().update({ time: index * seconds, playing: play });
  resetCamera();
}

export function goToPreviousShot() {
  const { time } = usePlayback.getState();
  const shot = shotAt(time);
  // Go to the start of this shot first, like most video editors do.
  const isAtStart = time - shot * seconds < STEP;
  goToShot(isAtStart ? Math.max(0, shot - 1) : shot);
}

export function goToNextShot() {
  goToShot(Math.min(shots.length - 1, shotAt(usePlayback.getState().time) + 1));
}

export function stepTime(direction: 1 | -1) {
  const { time, update } = usePlayback.getState();
  const next = Math.round((time + direction * STEP) * 100) / 100;
  update({ time: Math.min(duration, Math.max(0, next)), playing: false });
}

/** Formats seconds as minutes, seconds, and hundredths: 00:05.00 */
export function formatTime(time: number) {
  const hundredths = Math.floor(time * 100 + 0.001);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(hundredths / 6000))}:${pad(Math.floor(hundredths / 100) % 60)}.${pad(hundredths % 100)}`;
}
