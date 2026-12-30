import type { Clip, SequenceData, Track, TrackGroup } from "./types";

/* The rows of the timeline from top to bottom, with their places in pixels. */

type Place = { id: string; top: number; height: number };
export type ShotRow = Place & { type: "shots" };
export type GroupRow = Place & {
  type: "group";
  group: TrackGroup;
  tracks: Track[];
  isClosed: boolean;
};
export type TrackRow = Place & {
  type: "track";
  track: Track;
  isClosed: boolean;
};
export type Row = ShotRow | GroupRow | TrackRow;

export const SHOT_ROW = "shots";
const SHOT_HEIGHT = 40;
const CLOSED_HEIGHT = 20;
const GROUP_HEIGHT = 26;
export const rowHeights = { small: 28, medium: 38, large: 56 } as const;

export function buildRows(
  { tracks, groups }: SequenceData,
  closedIds: readonly string[],
  size: keyof typeof rowHeights,
): { rows: Row[]; height: number } {
  const rows: Row[] = [
    { type: "shots", id: SHOT_ROW, top: 0, height: SHOT_HEIGHT },
  ];
  let top = SHOT_HEIGHT;
  let lastGroup: string | null = null;
  for (const track of tracks) {
    const group = groups.find(({ id }) => id === track.groupId);
    const isGroupClosed = group !== undefined && closedIds.includes(group.id);
    if (group && group.id !== lastGroup) {
      rows.push({
        type: "group",
        id: group.id,
        group,
        tracks: tracks.filter(({ groupId }) => groupId === group.id),
        isClosed: isGroupClosed,
        top,
        height: GROUP_HEIGHT,
      });
      top += GROUP_HEIGHT;
    }
    lastGroup = group?.id ?? null;
    if (isGroupClosed) continue;
    const isClosed = closedIds.includes(track.id);
    const height = isClosed ? CLOSED_HEIGHT : rowHeights[size];
    rows.push({ type: "track", id: track.id, track, isClosed, top, height });
    top += height;
  }
  return { rows, height: top };
}

/** The rows that a part of the screen shows. */
export function visibleRows(rows: Row[], top: number, bottom: number) {
  return rows.filter((row) => row.top < bottom && row.top + row.height > top);
}

export function rowAt(rows: Row[], y: number): Row | null {
  return rows.find((row) => y >= row.top && y < row.top + row.height) ?? null;
}

/** The clips that touch a part of the time. */
export function visibleClips(clips: Clip[], from: number, to: number) {
  return clips.filter(
    ({ start, length }) => start < to && start + length > from,
  );
}

/** The clips inside of a box over some rows. */
export function clipsInBox(
  rows: Row[],
  box: { top: number; bottom: number; from: number; to: number },
): string[] {
  return visibleRows(rows, box.top, box.bottom).flatMap((row) =>
    row.type === "track"
      ? visibleClips(row.track.clips, box.from, box.to).map(({ id }) => id)
      : [],
  );
}

/**
 * The track of each moved clip, when all of them move the same number of rows
 * down among the tracks of their kind. Null when one of them has no place.
 */
export function moveTargets(
  { tracks }: SequenceData,
  clips: { track: Track; clip: Clip }[],
  grabbed: Track,
  target: Track,
  canTake: (track: Track, clip: Clip) => boolean,
): Map<string, string> | null {
  if (target.kind !== grabbed.kind) return null;
  const lanes = (kind: Track["kind"]) => tracks.filter((item) => item.kind === kind);
  const own = lanes(grabbed.kind);
  const step = own.indexOf(target) - own.indexOf(grabbed);
  const targets = new Map<string, string>();
  for (const { track, clip } of clips) {
    const same = lanes(track.kind);
    const next = same[same.indexOf(track) + step];
    if (!next || !canTake(next, clip)) return null;
    targets.set(clip.id, next.id);
  }
  return targets;
}

/** Distances between marks on the ruler, in seconds. */
const secondSteps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];

/** Frames between two labels, so they never touch. */
export function rulerStep(zoom: number, fps: number, minWidth = 84) {
  const frames = [1, 2, 5, 10, Math.round(fps / 2)].filter((step) => step < fps);
  return (
    [...frames, ...secondSteps.map((step) => step * fps)].find(
      (step) => step * zoom >= minWidth,
    ) ?? 7200 * fps
  );
}
