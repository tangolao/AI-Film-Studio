import type { SceneData } from "../scene/types";
import { usePlayback } from "../store/usePlaybackStore";
import { useScene } from "../store/useSceneStore";
import {
  timelineRuntime,
  useSequenceView,
  zoomLimits,
} from "../store/useSequenceView";
import { selectedClips } from "./actions";
import { clipEnd } from "./evaluate";
import { contentEnd } from "./operations";
import { filmFrames, framePosition } from "./time";

/* Zoom and scrolling of the timeline. */

export function limitZoom(zoom: number) {
  return Math.min(zoomLimits.max, Math.max(zoomLimits.min, zoom));
}

/** The frames that the timeline has room for: the film and some space. */
export function timelineFrames(scene: SceneData) {
  const { fps } = scene.sequence;
  const used = Math.max(filmFrames(scene), contentEnd(scene.sequence));
  return used + Math.max(fps * 5, Math.round(used * 0.25));
}

const playhead = () =>
  framePosition(usePlayback.getState().time, useScene.getState().sequence.fps);

/** Zooms around the playhead. */
export function zoomBy(factor: number) {
  const { zoom, update } = useSequenceView.getState();
  update({ zoom: limitZoom(zoom * factor) });
  // The timeline needs its new size before it can scroll.
  requestAnimationFrame(() =>
    timelineRuntime.scrollTo?.(playhead(), "center"),
  );
}

function zoomTo(start: number, end: number) {
  const width = Math.max(100, timelineRuntime.width() - 24);
  useSequenceView
    .getState()
    .update({ zoom: limitZoom(width / Math.max(1, end - start)) });
  requestAnimationFrame(() => timelineRuntime.scrollTo?.(start, "start"));
}

export function fitTimeline() {
  zoomTo(0, filmFrames(useScene.getState()));
}

export function zoomToClips() {
  const clips = selectedClips();
  if (clips.length === 0) return;
  zoomTo(
    Math.min(...clips.map(({ clip }) => clip.start)),
    Math.max(...clips.map(({ clip }) => clipEnd(clip))),
  );
}

export function revealPlayhead(isCentered = false) {
  timelineRuntime.scrollTo?.(playhead(), isCentered ? "center" : "start");
}
