import type { PointerEvent as ReactPointerEvent } from "react";
import {
  moveShot,
  setShotEnd,
  setShotStart,
} from "../../cinema/actions";
import {
  beginGesture,
  cancelGesture,
  endGesture,
} from "../../history/history";
import {
  changeMarker,
  clipRefusal,
  editableClips,
  editSequence,
  goToFrame,
  playheadFrame,
  selectClipRange,
  selectClips,
  selectMarker,
  selectShot,
  selectTrack,
  setRange,
  toggleClip,
} from "../../sequence/actions";
import { clipEnd } from "../../sequence/evaluate";
import {
  changeClips,
  copyClip,
  findClip,
  insertClips,
  moveClips,
  moveTracks,
  trimClip,
} from "../../sequence/operations";
import {
  buildRows,
  clipsInBox,
  moveTargets,
  rowAt,
  type Row,
} from "../../sequence/rows";
import { cutFrames, snapEdges, snapFrames, type Snap } from "../../sequence/snap";
import {
  formatLength,
  formatTimecode,
  toSeconds,
} from "../../sequence/time";
import type { SequenceData } from "../../sequence/types";
import { useScene } from "../../store/useSceneStore";
import {
  noFeedback,
  timelineRuntime,
  useSequenceView,
  type DragFeedback,
} from "../../store/useSequenceView";
import { useUi } from "../../store/useUiStore";

/* Everything that the pointer can drag in the timeline. */

/** A mouse always moves a little during a click. */
const MIN_DISTANCE = 4;
/** An edge snaps when it is this close on the screen. */
const SNAP_PIXELS = 8;
/** Near the border, the timeline scrolls on its own. */
const SCROLL_BORDER = 32;
const SCROLL_SPEED = 14;

const view = useSequenceView;
const sequence = () => useScene.getState().sequence;

type Point = {
  /** The place in frames, also between two of them. */
  frame: number;
  /** Pixels from the first row. */
  y: number;
  alt: boolean;
  shift: boolean;
};

type Handlers = {
  onStart?: () => void;
  onMove: (point: Point, start: Point) => void;
  onEnd?: () => void;
  onCancel?: () => void;
  onClick?: () => void;
  /** Reacts at once, for the ruler. */
  isInstant?: boolean;
};

function pointAt(x: number, y: number) {
  const { element, header, head } = timelineRuntime;
  if (!element) return { frame: 0, y: 0 };
  const box = element.getBoundingClientRect();
  return {
    frame: (x - box.left + element.scrollLeft - header) / view.getState().zoom,
    y: y - box.top + element.scrollTop - head,
  };
}

function autoScroll(x: number, y: number) {
  const { element, header, head } = timelineRuntime;
  if (!element) return false;
  const { left, right, top, bottom } = element.getBoundingClientRect();
  const before = [element.scrollLeft, element.scrollTop];
  if (x > right - SCROLL_BORDER) element.scrollLeft += SCROLL_SPEED;
  else if (x < left + header + SCROLL_BORDER / 2) {
    element.scrollLeft -= SCROLL_SPEED;
  }
  if (y > bottom - SCROLL_BORDER / 2) element.scrollTop += SCROLL_SPEED / 2;
  else if (y < top + head) element.scrollTop -= SCROLL_SPEED / 2;
  return before[0] !== element.scrollLeft || before[1] !== element.scrollTop;
}

export function showFeedback(patch: Partial<DragFeedback> | null) {
  view.getState().update({ drag: patch && { ...noFeedback, ...patch } });
}

let isBusy = false;

/** Follows one pointer until it goes up. Escape brings everything back. */
function startDrag(event: ReactPointerEvent, handlers: Handlers) {
  if (event.button !== 0 || isBusy) return;
  isBusy = true;
  const { pointerId } = event;
  let last = { x: event.clientX, y: event.clientY };
  let keys = { alt: event.altKey, shift: event.shiftKey };
  const origin = last;
  const start: Point = { ...pointAt(last.x, last.y), ...keys };
  let isMoving = false;
  let timer = 0;

  const run = () =>
    handlers.onMove({ ...pointAt(last.x, last.y), ...keys }, start);

  function begin() {
    isMoving = true;
    handlers.onStart?.();
    const scroll = () => {
      if (autoScroll(last.x, last.y)) run();
      timer = requestAnimationFrame(scroll);
    };
    timer = requestAnimationFrame(scroll);
  }

  function handleMove(next: PointerEvent) {
    if (next.pointerId !== pointerId) return;
    last = { x: next.clientX, y: next.clientY };
    keys = { alt: next.altKey, shift: next.shiftKey };
    if (!isMoving) {
      const distance = Math.hypot(last.x - origin.x, last.y - origin.y);
      if (distance < MIN_DISTANCE) return;
      begin();
    }
    run();
  }

  function finish(isCancelled: boolean) {
    window.removeEventListener("pointermove", handleMove);
    window.removeEventListener("pointerup", handleUp);
    window.removeEventListener("pointercancel", handleCancel);
    window.removeEventListener("blur", handleCancel);
    window.removeEventListener("keydown", handleKey, true);
    window.removeEventListener("keyup", handleKey, true);
    cancelAnimationFrame(timer);
    isBusy = false;
    if (!isMoving) {
      if (!isCancelled) handlers.onClick?.();
      return;
    }
    if (isCancelled) handlers.onCancel?.();
    else handlers.onEnd?.();
    showFeedback(null);
  }

  function handleUp(next: PointerEvent) {
    if (next.pointerId === pointerId) finish(false);
  }
  const handleCancel = () => finish(true);

  /** No shortcut can change the film in the middle of a drag. */
  function handleKey(next: KeyboardEvent) {
    if (!isMoving) return;
    next.preventDefault();
    next.stopImmediatePropagation();
    if (next.type === "keydown" && next.key === "Escape") return finish(true);
    if (next.key !== "Alt" && next.key !== "Shift") return;
    keys = { alt: next.altKey, shift: next.shiftKey };
    run();
  }

  window.addEventListener("pointermove", handleMove);
  window.addEventListener("pointerup", handleUp);
  window.addEventListener("pointercancel", handleCancel);
  window.addEventListener("blur", handleCancel);
  window.addEventListener("keydown", handleKey, true);
  window.addEventListener("keyup", handleKey, true);
  if (handlers.isInstant) {
    begin();
    run();
  }
}

function snapped(edges: number[], change: number, frames: number[]): Snap {
  const { snap, zoom } = view.getState();
  return snap
    ? snapEdges(edges, change, frames, SNAP_PIXELS / zoom)
    : { change: Math.round(change), at: null };
}

function currentRows(): Row[] {
  const { closedIds, rowSize } = view.getState();
  return buildRows(sequence(), closedIds, rowSize).rows;
}

const signed = (frames: number, fps: number) =>
  `${frames < 0 ? "−" : "+"}${formatLength(Math.abs(frames), fps)}`;

/* Clips */

export type ClipEdge = "start" | "end";

export function dragClip(
  event: ReactPointerEvent,
  id: string,
  edge: ClipEdge | null,
) {
  if (event.button !== 0) return;
  const wasSelected = view.getState().clipIds.includes(id);
  // On a touch screen, a drag over a clip scrolls until it is selected.
  if (event.pointerType === "touch" && !wasSelected) return;
  if (event.shiftKey) selectClipRange(id);
  else if (event.metaKey || event.ctrlKey) toggleClip(id);
  else if (!wasSelected) selectClips([id]);

  const grabbed = findClip(sequence(), id);
  if (!grabbed) return;
  const isPlain = !event.shiftKey && !event.metaKey && !event.ctrlKey;
  const onClick = () => {
    if (wasSelected && isPlain) selectClips([id]);
  };
  if (grabbed.track.locked) {
    startDrag(event, {
      onClick,
      onStart: () =>
        useUi.getState().notify(`Unlock ${grabbed.track.name} to change it.`),
      onMove: () => {},
    });
    return;
  }
  if (edge) dragEdge(event, id, edge, onClick);
  else dragBody(event, id, onClick);
}

function dragEdge(
  event: ReactPointerEvent,
  id: string,
  edge: ClipEdge,
  onClick: () => void,
) {
  let before: SequenceData;
  let ids: string[] = [];
  let frames: number[] = [];

  startDrag(event, {
    onClick,
    onStart() {
      before = sequence();
      ids = editableClips().map(({ clip }) => clip.id);
      if (!ids.includes(id)) ids = [id];
      frames = snapFrames(useScene.getState(), playheadFrame(), new Set(ids));
      beginGesture(ids.length === 1 ? "Trim clip" : `Trim ${ids.length} clips`);
    },
    onMove(point, start) {
      const own = findClip(before, id)?.clip;
      if (!own) return;
      const place = edge === "start" ? own.start : clipEnd(own);
      const { change, at } = snapped([place], point.frame - start.frame, frames);
      const next = changeClips(before, ids, (clip) =>
        trimClip(
          clip,
          edge,
          (edge === "start" ? clip.start : clipEnd(clip)) + change,
          before.fps,
        ),
      );
      editSequence("Trim clip", next);
      const clip = findClip(next, id)?.clip;
      if (!clip) return;
      const frame = edge === "start" ? clip.start : clipEnd(clip);
      showFeedback({
        snapFrame: at === frame ? at : null,
        text: `${formatTimecode(frame, before.fps)}, ${formatLength(clip.length, before.fps)}`,
      });
    },
    onEnd: endGesture,
    onCancel: cancelGesture,
  });
}

function dragBody(event: ReactPointerEvent, id: string, onClick: () => void) {
  let before: SequenceData;
  let frames: number[] = [];
  let rows: Row[] = [];
  let clips: ReturnType<typeof editableClips> = [];
  /** Made once, so the copies keep their IDs during the drag. */
  let copies: ReturnType<typeof editableClips> = [];

  startDrag(event, {
    onClick,
    onStart() {
      before = sequence();
      clips = editableClips();
      copies = clips.map(({ track, clip }) => ({ track, clip: copyClip(clip) }));
      rows = currentRows();
      frames = snapFrames(
        useScene.getState(),
        playheadFrame(),
        new Set(clips.map(({ clip }) => clip.id)),
      );
      beginGesture(
        clips.length === 1
          ? `Move ${clips[0].clip.name}`
          : `Move ${clips.length} clips`,
      );
    },
    onMove(point, start) {
      const grabbed = clips.find(({ clip }) => clip.id === id);
      if (!grabbed) return;
      const first = Math.min(...clips.map(({ clip }) => clip.start));
      const wanted = Math.max(-first, point.frame - start.frame);
      const { change, at } = snapped(
        clips.flatMap(({ clip }) => [clip.start, clipEnd(clip)]),
        wanted,
        frames,
      );

      const row = rowAt(rows, point.y);
      const target = row?.type === "track" ? row.track : null;
      const isOther = target !== null && target.id !== grabbed.track.id;
      const moving = point.alt ? copies : clips;
      const targets = isOther
        ? moveTargets(
            before,
            moving,
            grabbed.track,
            target,
            (track, clip) => !track.locked && clipRefusal(track, clip) === null,
          )
        : new Map<string, string>();
      const isInvalid = targets === null || row?.type === "shots";

      const ids = moving.map(({ clip }) => clip.id);
      const base = point.alt
        ? insertClips(
            before,
            copies.map(({ track, clip }) => ({ trackId: track.id, clip })),
          )
        : before;
      const next = moveClips(base, ids, change, targets ?? undefined);
      editSequence("Move clips", next);
      view.getState().update({ clipIds: ids });
      const place = grabbed.clip.start + Math.max(-first, change);
      showFeedback({
        snapFrame: at,
        targetId: isOther ? target.id : null,
        isInvalid: isOther && isInvalid,
        text:
          isOther && isInvalid
            ? "These clips do not fit on this track"
            : `${point.alt ? "Copy to " : ""}${formatTimecode(place, before.fps)}, ${signed(place - grabbed.clip.start, before.fps)}`,
      });
    },
    onEnd: endGesture,
    onCancel() {
      cancelGesture();
      view.getState().update({ clipIds: clips.map(({ clip }) => clip.id) });
    },
  });
}

/** Selects all clips in a box. Shift keeps the old selection. */
export function dragBox(event: ReactPointerEvent) {
  const kept = event.shiftKey ? view.getState().clipIds : [];
  if (event.pointerType === "touch") return;
  startDrag(event, {
    onClick: () => selectClips(kept),
    onMove(point, start) {
      const { zoom } = view.getState();
      const [from, to] = [start.frame, point.frame].sort((a, b) => a - b);
      const [top, bottom] = [start.y, point.y].sort((a, b) => a - b);
      const ids = clipsInBox(currentRows(), { from, to, top, bottom });
      selectClips([...new Set([...kept, ...ids])], false);
      showFeedback({
        box: {
          x: Math.max(0, from) * zoom,
          y: top,
          width: (to - Math.max(0, from)) * zoom,
          height: bottom - top,
        },
      });
    },
    onEnd: () => selectClips(view.getState().clipIds),
    onCancel: () => selectClips(kept),
  });
}

/* The ruler */

export function dragPlayhead(event: ReactPointerEvent) {
  if (event.shiftKey) {
    dragNewRange(event);
    return;
  }
  startDrag(event, {
    isInstant: true,
    onMove: ({ frame }) => goToFrame(frame),
  });
}

function dragNewRange(event: ReactPointerEvent) {
  startDrag(event, {
    onStart: () => beginGesture("Set playback range"),
    onMove(point, start) {
      const [from, to] = [start.frame, point.frame].sort((a, b) => a - b);
      setRange({ start: from, end: to });
    },
    onEnd: endGesture,
    onCancel: cancelGesture,
  });
}

export function dragRange(event: ReactPointerEvent, edge: ClipEdge) {
  event.stopPropagation();
  const { range } = sequence();
  if (!range) return;
  const frames = snapFrames(useScene.getState(), playheadFrame()).filter(
    (frame) => frame !== range[edge],
  );
  startDrag(event, {
    onStart: () => beginGesture("Set playback range"),
    onMove(point, start) {
      const { change, at } = snapped([range[edge]], point.frame - start.frame, frames);
      const frame = Math.max(0, range[edge] + change);
      setRange(
        edge === "start"
          ? { start: Math.min(frame, range.end - 1), end: range.end }
          : { start: range.start, end: Math.max(frame, range.start + 1) },
      );
      showFeedback({ snapFrame: at, text: formatTimecode(frame, sequence().fps) });
    },
    onEnd: endGesture,
    onCancel: cancelGesture,
  });
}

export function dragMarker(event: ReactPointerEvent, id: string) {
  event.stopPropagation();
  if (event.button !== 0) return;
  selectMarker(id);
  const marker = sequence().markers.find((item) => item.id === id);
  if (!marker) return;
  const frames = snapFrames(
    useScene.getState(),
    playheadFrame(),
    new Set([id]),
  );
  startDrag(event, {
    onClick: () => goToFrame(marker.frame),
    onStart: () => beginGesture(`Move marker ${marker.name}`),
    onMove(point, start) {
      const { change, at } = snapped([marker.frame], point.frame - start.frame, frames);
      const frame = Math.max(0, marker.frame + change);
      changeMarker(id, { frame }, "Move");
      showFeedback({ snapFrame: at, text: formatTimecode(frame, sequence().fps) });
    },
    onEnd: endGesture,
    onCancel: cancelGesture,
  });
}

/* Shots */

/** The start edge moves a cut. The end edge changes the length of the film. */
export function dragShot(
  event: ReactPointerEvent,
  index: number,
  edge: ClipEdge | null,
) {
  if (event.button !== 0) return;
  const scene = useScene.getState();
  const { fps } = scene.sequence;
  const { shots } = scene.film;
  const shot = shots[index];
  const cuts = cutFrames(scene);
  const wasSelected = view.getState().shotId === shot.id;
  if (event.pointerType === "touch" && !wasSelected) return;
  selectShot(shot.id);
  const onClick = () => goToFrame(cuts[index]);

  if (edge) {
    const place = cuts[edge === "start" ? index : index + 1];
    const frames = snapFrames(scene, playheadFrame()).filter(
      (frame) => frame !== place,
    );
    startDrag(event, {
      onStart: () => beginGesture(`Change length of ${shot.name}`),
      onMove(point, start) {
        const { change, at } = snapped([place], point.frame - start.frame, frames);
        const time = toSeconds(place + change, fps);
        if (edge === "start") setShotStart(shot.id, time);
        else setShotEnd(shot.id, time);
        const now = cutFrames(useScene.getState());
        const frame = now[edge === "start" ? index : index + 1];
        showFeedback({
          snapFrame: at === frame ? at : null,
          text: `${formatTimecode(frame, fps)}, ${formatLength(now[index + 1] - now[index], fps)}`,
        });
      },
      onEnd: endGesture,
      onCancel: cancelGesture,
    });
    return;
  }

  let gap = index;
  startDrag(event, {
    onClick,
    onMove({ frame }) {
      // The closest cut to the pointer.
      gap = cuts.reduce(
        (best, cut, item) =>
          Math.abs(cut - frame) < Math.abs(cuts[best] - frame) ? item : best,
        0,
      );
      showFeedback({ snapFrame: cuts[gap], text: `Move ${shot.name} here` });
    },
    // Taking the shot out moves all later places by one.
    onEnd: () => moveShot(shot.id, gap > index ? gap - 1 : gap),
  });
}

/* Tracks */

type TrackPlace = { beforeId: string | null; groupId: string | null; y: number };

function placeAt(rows: Row[], y: number): TrackPlace {
  const { tracks } = sequence();
  const row = rowAt(rows, y);
  const last = rows[rows.length - 1];
  if (!row) return { beforeId: null, groupId: null, y: last.top + last.height };
  if (row.type === "shots") {
    return { beforeId: tracks[0]?.id ?? null, groupId: null, y: row.height };
  }
  const isUpper = y < row.top + row.height / 2;
  if (row.type === "group") {
    return isUpper
      ? { beforeId: row.tracks[0].id, groupId: null, y: row.top }
      : {
          beforeId: row.tracks[0].id,
          groupId: row.group.id,
          y: row.top + row.height,
        };
  }
  const next = tracks[tracks.indexOf(row.track) + 1];
  return {
    beforeId: isUpper ? row.track.id : (next?.id ?? null),
    groupId: row.track.groupId,
    y: isUpper ? row.top : row.top + row.height,
  };
}

/** Moves one track, or a group with all of its tracks. */
export function dragTracks(event: ReactPointerEvent, row: Row) {
  if (row.type === "shots" || event.button !== 0) return;
  const isGroup = row.type === "group";
  if (!isGroup) selectTrack(row.track.id);
  if (event.pointerType === "touch") return;
  const moved = isGroup ? row.tracks : [row.track];
  const rows = currentRows();
  let place: TrackPlace | null = null;
  startDrag(event, {
    onMove({ y }) {
      place = placeAt(rows, y);
      showFeedback({ dropY: place.y });
    },
    onEnd() {
      if (!place) return;
      const locked = moved.find((track) => track.locked);
      if (locked) {
        useUi.getState().notify(`Unlock ${locked.name} to change it.`);
        return;
      }
      const ids = moved.map(({ id }) => id);
      if (place.beforeId && ids.includes(place.beforeId)) {
        // Only the group can change at the same place.
        if (isGroup || row.track.groupId === place.groupId) return;
        const { tracks } = sequence();
        const next = tracks[tracks.indexOf(row.track) + 1];
        place = { ...place, beforeId: next?.id ?? null };
      }
      editSequence(
        isGroup ? `Move group ${row.group.name}` : `Move track ${row.track.name}`,
        moveTracks(
          sequence(),
          ids,
          place.beforeId,
          isGroup ? row.group.id : place.groupId,
        ),
      );
    },
  });
}
