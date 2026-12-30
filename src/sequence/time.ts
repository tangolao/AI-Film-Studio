import type { FilmSettings } from "../cinema/types";
import { durationOf } from "../timeline/timeline";
import type { FrameRange, SequenceData } from "./types";

/* Turns frames into seconds and back. Seconds are only for playback. */

/** Four hours. Longer films do not fit in the memory of a browser anyway. */
export const MAX_SECONDS = 4 * 60 * 60;

export function toSeconds(frame: number, fps: number) {
  return frame / fps;
}

/** The nearest whole frame. */
export function toFrame(seconds: number, fps: number) {
  return Math.round(seconds * fps);
}

/**
 * The exact place between frames. Values that are a frame apart from a tiny
 * error become that frame, so playback and scrubbing agree at every edge.
 */
export function framePosition(seconds: number, fps: number) {
  const value = seconds * fps;
  const whole = Math.round(value);
  return Math.abs(value - whole) < 1e-4 ? whole : value;
}

/** The frame that is on the screen at a time. */
export function frameAt(seconds: number, fps: number) {
  return Math.floor(framePosition(seconds, fps));
}

/** The same moment in another frame rate, as a whole frame. */
export function convertFrame(frame: number, from: number, to: number) {
  return Math.round((frame * to) / from);
}

type Film = { film: FilmSettings; sequence: SequenceData };

/** The length of the film in seconds. */
export function filmDuration({ film, sequence }: Film) {
  return sequence.duration === null
    ? durationOf(film.shots)
    : toSeconds(sequence.duration, sequence.fps);
}

/** The length in frames. A part of a frame counts as a whole one. */
export function filmFrames(scene: Film) {
  const { duration, fps } = scene.sequence;
  if (duration !== null) return duration;
  return Math.max(1, Math.ceil(framePosition(filmDuration(scene), fps)));
}

/** The part that plays, in seconds. */
export function playSpan(scene: Film): FrameRange {
  const { range, fps } = scene.sequence;
  const end = filmDuration(scene);
  if (!range) return { start: 0, end };
  const start = toSeconds(range.start, fps);
  // A film that became shorter can leave its range behind.
  if (start >= end) return { start: 0, end };
  return { start, end: Math.min(end, toSeconds(range.end, fps)) };
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Hours, minutes, seconds, and frames: 00:00:05:12 */
export function formatTimecode(frame: number, fps: number) {
  const whole = Math.max(0, Math.floor(frame));
  const seconds = Math.floor(whole / fps);
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
    whole % fps,
  ]
    .map(pad)
    .join(":");
}

/**
 * Reads a timecode. The last part is the frame, so "2:12" is two seconds and
 * twelve frames. One number, such as "2.5" or "2.5s", is a time in seconds.
 */
export function parseTimecode(text: string, fps: number): number | null {
  const clean = text.trim().replace(",", ".");
  if (/^(\d+\.?\d*|\.\d+)\s*s?$/.test(clean)) {
    return toFrame(Number.parseFloat(clean), fps);
  }
  if (!/^\d+([:;]\d+){1,3}$/.test(clean)) return null;
  const parts = clean.split(/[:;]/).map(Number);
  const frames = parts.pop() ?? 0;
  const seconds = parts.reduce((total, part) => total * 60 + part, 0);
  return frames < fps ? seconds * fps + frames : null;
}

/** A short text for a length, such as "2.5 s". */
export function formatLength(frames: number, fps: number) {
  return `${Math.round((frames / fps) * 100) / 100} s`;
}
