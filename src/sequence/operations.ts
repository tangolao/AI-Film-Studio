import type { Easing } from "../cinema/types";
import { ease } from "../cinema/easing";
import { createId } from "../scene/id";
import { clipEnd, mixColors, motionAt, poseFrom } from "./evaluate";
import { convertFrame } from "./time";
import type {
  Clip,
  FrameRate,
  Marker,
  SequenceData,
  Track,
} from "./types";

/*
 * Pure functions that change the timeline. Each one returns new data and never
 * edits the old one. Locked tracks are checked in actions.ts.
 */

/* Finding */

export type FoundClip = { track: Track; clip: Clip };

export function findClip(
  { tracks }: SequenceData,
  id: string,
): FoundClip | null {
  for (const track of tracks) {
    const clip = track.clips.find((item) => item.id === id);
    if (clip) return { track, clip };
  }
  return null;
}

/** The clips with these IDs, in the order of the tracks and the time. */
export function findClips({ tracks }: SequenceData, ids: string[]): FoundClip[] {
  const wanted = new Set(ids);
  return tracks.flatMap((track) =>
    track.clips
      .filter((clip) => wanted.has(clip.id))
      .sort((a, b) => a.start - b.start)
      .map((clip) => ({ track, clip })),
  );
}

/** The frame after the last clip. */
export function contentEnd({ tracks }: SequenceData) {
  return Math.max(
    0,
    ...tracks.flatMap(({ clips }) => clips.map((clip) => clipEnd(clip))),
  );
}

/* Tracks */

/** Keeps the tracks of a group next to each other, and drops empty groups. */
function tidyGroups(sequence: SequenceData): SequenceData {
  const { tracks, groups } = sequence;
  const sorted: Track[] = [];
  for (const track of tracks) {
    if (sorted.includes(track)) continue;
    if (track.groupId) {
      sorted.push(...tracks.filter((item) => item.groupId === track.groupId));
    } else sorted.push(track);
  }
  return {
    ...sequence,
    tracks: sorted,
    groups: groups.filter(({ id }) => tracks.some((item) => item.groupId === id)),
  };
}

export function insertTracks(
  sequence: SequenceData,
  tracks: Track[],
  index = sequence.tracks.length,
): SequenceData {
  return tidyGroups({
    ...sequence,
    tracks: sequence.tracks.toSpliced(index, 0, ...tracks),
  });
}

export function patchTracks(
  sequence: SequenceData,
  ids: string[],
  patch: Partial<Track>,
): SequenceData {
  return {
    ...sequence,
    tracks: sequence.tracks.map((track) =>
      ids.includes(track.id) ? { ...track, ...patch } : track,
    ),
  };
}

export function removeTracks(
  sequence: SequenceData,
  ids: string[],
): SequenceData {
  return tidyGroups({
    ...sequence,
    tracks: sequence.tracks.filter(({ id }) => !ids.includes(id)),
  });
}

/** Copies a clip. It shares nothing that could change later. */
export function copyClip<T extends Clip>(clip: T): T {
  return { ...structuredClone(clip), id: createId() };
}

export function copyTrack(track: Track, name = `${track.name} copy`): Track {
  return {
    ...structuredClone(track),
    id: createId(),
    name,
    // A copy that is locked could not be changed.
    locked: false,
    clips: track.clips.map(copyClip),
  };
}

/**
 * Moves tracks before another one, or to the end. They join the given group,
 * and null takes them out of their group.
 */
export function moveTracks(
  sequence: SequenceData,
  ids: string[],
  beforeId: string | null,
  groupId: string | null,
): SequenceData {
  const moved = sequence.tracks.filter(({ id }) => ids.includes(id));
  const others = sequence.tracks.filter(({ id }) => !ids.includes(id));
  const index = others.findIndex(({ id }) => id === beforeId);
  return tidyGroups({
    ...sequence,
    tracks: others.toSpliced(
      index < 0 ? others.length : index,
      0,
      ...moved.map((track) => ({ ...track, groupId })),
    ),
  });
}

export function groupTracks(
  sequence: SequenceData,
  ids: string[],
  name: string,
): SequenceData {
  const group = { id: createId(), name };
  return tidyGroups({
    ...patchTracks(sequence, ids, { groupId: group.id }),
    groups: [...sequence.groups, group],
  });
}

export function ungroupTracks(
  sequence: SequenceData,
  groupId: string,
): SequenceData {
  const ids = sequence.tracks
    .filter((track) => track.groupId === groupId)
    .map(({ id }) => id);
  return tidyGroups(patchTracks(sequence, ids, { groupId: null }));
}

/* Clips */

const byStart = (clips: Clip[]) => clips.sort((a, b) => a.start - b.start);

export function insertClips(
  sequence: SequenceData,
  added: { trackId: string; clip: Clip }[],
): SequenceData {
  return {
    ...sequence,
    tracks: sequence.tracks.map((track) => {
      const clips = added
        .filter((item) => item.trackId === track.id)
        .map((item) => item.clip);
      return clips.length === 0
        ? track
        : { ...track, clips: byStart([...track.clips, ...clips]) };
    }),
  };
}

export function removeClips(
  sequence: SequenceData,
  ids: string[],
): SequenceData {
  const gone = new Set(ids);
  return {
    ...sequence,
    tracks: sequence.tracks.map((track) =>
      track.clips.some(({ id }) => gone.has(id))
        ? { ...track, clips: track.clips.filter(({ id }) => !gone.has(id)) }
        : track,
    ),
  };
}

export function changeClips(
  sequence: SequenceData,
  ids: string[],
  change: (clip: Clip) => Clip,
): SequenceData {
  const wanted = new Set(ids);
  return {
    ...sequence,
    tracks: sequence.tracks.map((track) =>
      track.clips.some(({ id }) => wanted.has(id))
        ? {
            ...track,
            clips: byStart(
              track.clips.map((clip) => (wanted.has(clip.id) ? change(clip) : clip)),
            ),
          }
        : track,
    ),
  };
}

/** Moves clips in time and, with a map, to other tracks. */
export function moveClips(
  sequence: SequenceData,
  ids: string[],
  frames: number,
  /** The new track of each clip that changes its track. */
  targets: ReadonlyMap<string, string> = new Map(),
): SequenceData {
  const found = findClips(sequence, ids);
  const first = Math.min(...found.map(({ clip }) => clip.start));
  // All clips stop together at the start, so their distances stay the same.
  const change = Math.max(-first, Math.round(frames));
  return insertClips(
    removeClips(sequence, ids),
    found.map(({ track, clip }) => ({
      trackId: targets.get(clip.id) ?? track.id,
      clip: { ...clip, start: clip.start + change },
    })),
  );
}

/** Keeps the mixes inside of a clip that became shorter. */
function limitBlends(clip: Clip): Clip {
  if (clip.kind === "animation") {
    return {
      ...clip,
      blendIn: Math.min(clip.blendIn, clip.length),
      blendOut: Math.min(clip.blendOut, clip.length),
    };
  }
  if (clip.kind === "motion") {
    return {
      ...clip,
      turnIn: Math.min(clip.turnIn, clip.length),
      turnOut: Math.min(clip.turnOut, clip.length),
    };
  }
  return clip;
}

/**
 * Moves one end of a clip. An animation shows the same pose at every frame that
 * is left. A movement or a change of a value always runs from its start to its
 * end, so a new length changes its speed.
 */
export function trimClip(
  clip: Clip,
  edge: "start" | "end",
  frame: number,
  fps: number,
): Clip {
  const end = clipEnd(clip);
  if (edge === "end") {
    return limitBlends({
      ...clip,
      length: Math.max(1, Math.round(frame) - clip.start),
    });
  }
  const start = Math.min(end - 1, Math.max(0, Math.round(frame)));
  const next = limitBlends({ ...clip, start, length: end - start });
  return next.kind === "animation"
    ? {
        ...next,
        offset: next.offset + ((start - clip.start) / fps) * next.speed,
      }
    : next;
}

/** The two curves that come closest to one curve that is cut in the middle. */
const halves: Record<Easing, [Easing, Easing]> = {
  linear: ["linear", "linear"],
  in: ["in", "linear"],
  out: ["linear", "out"],
  inOut: ["in", "out"],
};

/** Cuts a clip in two at a frame. Null when the frame is not inside of it. */
export function splitClip(
  clip: Clip,
  frame: number,
  fps: number,
): [Clip, Clip] | null {
  const at = Math.round(frame);
  if (at <= clip.start || at >= clipEnd(clip)) return null;
  const first = trimClip(clip, "end", at, fps);
  const second: Clip = { ...trimClip(clip, "start", at, fps), id: createId() };
  const amount = (at - clip.start) / clip.length;

  if (first.kind === "animation" && second.kind === "animation") {
    return [
      { ...first, blendOut: 0 },
      { ...second, blendIn: 0 },
    ];
  }
  if (
    clip.kind === "motion" &&
    first.kind === "motion" &&
    second.kind === "motion"
  ) {
    const middle = poseFrom(motionAt(clip, at));
    const [easeFirst, easeSecond] = halves[clip.easing];
    return [
      { ...first, to: middle, easing: easeFirst, turnOut: 0 },
      { ...second, from: middle, easing: easeSecond, turnIn: 0 },
    ];
  }
  if (first.kind === "environment" && second.kind === "environment") {
    const middle =
      first.from + (first.to - first.from) * ease(first.easing, amount);
    const [easeFirst, easeSecond] = halves[first.easing];
    return [
      { ...first, to: middle, easing: easeFirst },
      { ...second, from: middle, easing: easeSecond },
    ];
  }
  if (first.kind === "light" && second.kind === "light") {
    if (first.property === "intensity" && second.property === "intensity") {
      const middle =
        first.from + (first.to - first.from) * ease(first.easing, amount);
      const [easeFirst, easeSecond] = halves[first.easing];
      return [
        { ...first, to: middle, easing: easeFirst },
        { ...second, from: middle, easing: easeSecond },
      ];
    }
    if (first.property === "color" && second.property === "color") {
      const middle = mixColors(first.from, first.to, ease(first.easing, amount));
      const [easeFirst, easeSecond] = halves[first.easing];
      return [
        { ...first, to: middle, easing: easeFirst },
        { ...second, from: middle, easing: easeSecond },
      ];
    }
  }
  return [first, second];
}

/** Splits clips and returns the IDs of the new second halves. */
export function splitClips(
  sequence: SequenceData,
  ids: string[],
  frame: number,
): { sequence: SequenceData; newIds: string[] } {
  let next = sequence;
  const newIds: string[] = [];
  for (const { track, clip } of findClips(sequence, ids)) {
    const parts = splitClip(clip, frame, sequence.fps);
    if (!parts) continue;
    next = insertClips(removeClips(next, [clip.id]), [
      { trackId: track.id, clip: parts[0] },
      { trackId: track.id, clip: parts[1] },
    ]);
    newIds.push(parts[1].id);
  }
  return { sequence: next, newIds };
}

/* Markers */

export function patchMarker(
  sequence: SequenceData,
  id: string,
  patch: Partial<Marker>,
): SequenceData {
  return withMarkers(
    sequence,
    sequence.markers.map((item) => (item.id === id ? { ...item, ...patch } : item)),
  );
}

export function withMarkers(
  sequence: SequenceData,
  markers: Marker[],
): SequenceData {
  return {
    ...sequence,
    markers: [...markers].sort((a, b) => a.frame - b.frame),
  };
}

/* Time */

/**
 * Changes the frame rate. Everything keeps its time in seconds, rounded to the
 * nearest new frame. Both ends of a clip are rounded on their own, so clips
 * that touch still touch afterwards.
 */
export function changeFrameRate(
  sequence: SequenceData,
  fps: FrameRate,
): SequenceData {
  const convert = (frame: number) => convertFrame(frame, sequence.fps, fps);
  const { duration, range } = sequence;
  return {
    ...sequence,
    fps,
    duration: duration === null ? null : Math.max(1, convert(duration)),
    range: range && {
      start: convert(range.start),
      end: Math.max(convert(range.start) + 1, convert(range.end)),
    },
    tracks: sequence.tracks.map((track) => ({
      ...track,
      clips: track.clips.map((clip) => {
        const start = convert(clip.start);
        const next = {
          ...clip,
          start,
          length: Math.max(1, convert(clipEnd(clip)) - start),
        };
        if (next.kind === "animation") {
          next.blendIn = convert(next.blendIn);
          next.blendOut = convert(next.blendOut);
        }
        if (next.kind === "motion") {
          next.turnIn = convert(next.turnIn);
          next.turnOut = convert(next.turnOut);
        }
        return limitBlends(next);
      }),
    })),
    markers: sequence.markers.map((marker) => ({
      ...marker,
      frame: convert(marker.frame),
    })),
  };
}
