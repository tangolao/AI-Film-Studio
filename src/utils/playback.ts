import { framePosition, playSpan, toSeconds } from "../sequence/time";
import { useEditor } from "../store/useEditorStore";
import { usePlayback } from "../store/usePlaybackStore";
import { useScene } from "../store/useSceneStore";
import {
  currentDuration,
  currentShotIndex,
  currentShots,
} from "../store/useTimelineStore";
import { shotStart } from "../timeline/timeline";

/** Closer than this, the playhead is at the start of a shot. */
const NEAR_START = 0.1;

/** The moment of the frame that is on the screen. */
function wholeFrame(time: number) {
  const { fps } = useScene.getState().sequence;
  const frame = Math.round(framePosition(time, fps));
  return Math.min(currentDuration(), toSeconds(frame, fps));
}

/** Plays from the playhead, or from the start of the range outside of it. */
export function togglePlayback() {
  const { playing, time, update } = usePlayback.getState();
  if (playing) {
    // Stop on a frame, so the picture is one that the film really has.
    update({ playing: false, time: wholeFrame(time) });
    return;
  }
  const { start, end } = playSpan(useScene.getState());
  const isInside = time >= start && time < end;
  update({ playing: true, time: isInside ? time : start });
}

/** Stops and goes back to where the playback range starts. */
export function stopPlayback() {
  const { start } = playSpan(useScene.getState());
  usePlayback.getState().update({ time: start, playing: false });
}

export function restartPlayback() {
  const { start } = playSpan(useScene.getState());
  usePlayback.getState().update({ time: start, playing: true });
}

export function goToEnd() {
  usePlayback.getState().update({ time: currentDuration(), playing: false });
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
  const isAtStart = time - shotStart(shots, shot) < NEAR_START;
  goToShot(isAtStart ? Math.max(0, shot - 1) : shot);
}

export function goToNextShot() {
  const shots = currentShots();
  const next = currentShotIndex(usePlayback.getState().time) + 1;
  goToShot(Math.min(shots.length - 1, next));
}
