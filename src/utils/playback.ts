import { useEditor } from "../store/useEditorStore";
import { usePlayback } from "../store/usePlaybackStore";
import {
  currentDuration,
  currentShotIndex,
  currentShots,
} from "../store/useTimelineStore";
import { shotStart } from "../timeline/timeline";

const STEP = 0.1;

export function togglePlayback() {
  const { playing, time, update } = usePlayback.getState();
  update({ playing: !playing, time: time >= currentDuration() ? 0 : time });
}

export function goToStart() {
  usePlayback.getState().update({ time: 0, playing: false });
}

/** Returns to the perspective camera of the current shot. */
export function resetCamera() {
  const { cameraReset, update } = useEditor.getState();
  update({ view: "perspective", cameraReset: cameraReset + 1 });
}

/** Shows the picture of a shot: its camera, or its saved viewpoint. */
export function showShotView(index: number) {
  if (currentShots()[index]?.cameraId) {
    useEditor.getState().update({ view: "camera", viewCameraId: null });
  } else resetCamera();
}

/** Moves to the start of a shot and shows it. */
export function goToShot(index: number, play = false) {
  const shots = currentShots();
  usePlayback
    .getState()
    .update({ time: shotStart(shots, index), playing: play });
  showShotView(index);
}

export function goToPreviousShot() {
  const { time } = usePlayback.getState();
  const shots = currentShots();
  const shot = currentShotIndex(time);
  // Go to the start of this shot first, like most video editors do.
  const isAtStart = time - shotStart(shots, shot) < STEP;
  goToShot(isAtStart ? Math.max(0, shot - 1) : shot);
}

export function goToNextShot() {
  const shots = currentShots();
  const next = currentShotIndex(usePlayback.getState().time) + 1;
  goToShot(Math.min(shots.length - 1, next));
}

export function stepTime(direction: 1 | -1) {
  const { time, update } = usePlayback.getState();
  const next = Math.round((time + direction * STEP) * 100) / 100;
  update({ time: Math.min(currentDuration(), Math.max(0, next)), playing: false });
}

/** Formats seconds as minutes, seconds, and hundredths: 00:05.00 */
export function formatTime(time: number) {
  const hundredths = Math.floor(time * 100 + 0.001);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(hundredths / 6000))}:${pad(Math.floor(hundredths / 100) % 60)}.${pad(hundredths % 100)}`;
}
