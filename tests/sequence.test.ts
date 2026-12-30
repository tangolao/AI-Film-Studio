import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { commands } from "../src/commands/commands";
import { findShortcut } from "../src/commands/shortcuts";
import {
  deleteWithCameras,
  moveShot,
  setShotDuration,
} from "../src/cinema/actions";
import {
  beginGesture,
  cancelGesture,
  endGesture,
  redo,
  undo,
} from "../src/history/history";
import { duplicateSelection } from "../src/scene/actions";
import { createEmptyScene, createPrimitive } from "../src/scene/factory";
import { insertObject } from "../src/scene/operations";
import { select } from "../src/scene/selection";
import {
  addEvent,
  addMarker,
  addMotion,
  addTrack,
  addVisibility,
  changeMarker,
  clearClipboard,
  copyClips,
  cutClips,
  deleteMarker,
  deleteTimelineSelection,
  deleteTrack,
  duplicateClips,
  duplicateMarker,
  duplicateTrack,
  editSequence,
  goToClipEdge,
  goToFrame,
  goToMarker,
  groupTracksOf,
  moveTrackBy,
  nudgeClips,
  pasteClips,
  patchClip,
  playheadFrame,
  renameTrack,
  selectAllClips,
  selectClipRange,
  selectClips,
  selectTrack,
  setClipEdge,
  setDuration,
  setFrameRate,
  setRange,
  setRangeEdge,
  splitAtPlayhead,
  stepFrame,
  toggleClip,
  toggleTrackFlag,
  trimToPlayhead,
  ungroup,
} from "../src/sequence/actions";
import { clipEnd } from "../src/sequence/evaluate";
import {
  changeFrameRate,
  findClip,
  moveClips,
  splitClip,
  trimClip,
} from "../src/sequence/operations";
import {
  buildRows,
  clipsInBox,
  moveTargets,
  rowAt,
  rulerStep,
  visibleRows,
} from "../src/sequence/rows";
import { cutFrames, snapEdges, snapFrames } from "../src/sequence/snap";
import {
  convertFrame,
  filmDuration,
  filmFrames,
  formatTimecode,
  frameAt,
  parseTimecode,
  playSpan,
  toFrame,
  toSeconds,
} from "../src/sequence/time";
import {
  frameRates,
  trackKinds,
  type AnimationClip,
  type Clip,
  type MotionClip,
  type SequenceData,
} from "../src/sequence/types";
import {
  createAnimationClip,
  createEnvironmentClip,
  createEventClip,
  createLightClip,
  createMotionClip,
  createTrack,
  createVisibilityClip,
  emptySequence,
} from "../src/sequence/values";
import { useHistory } from "../src/store/useHistoryStore";
import { usePlayback } from "../src/store/usePlaybackStore";
import { useScene } from "../src/store/useSceneStore";
import {
  noTimelineSelection,
  useSequenceView,
} from "../src/store/useSequenceView";
import { useTimeline } from "../src/store/useTimelineStore";
import { useUi } from "../src/store/useUiStore";
import {
  goToEnd,
  restartPlayback,
  stopPlayback,
  togglePlayback,
} from "../src/utils/playback";
import { resetScene } from "./support/helpers";

const sequence = () => useScene.getState().sequence;
const entries = () => useHistory.getState().position;
const view = () => useSequenceView.getState();
const clipOf = (id: string) => {
  const found = findClip(sequence(), id);
  assert.ok(found, "the clip is there");
  return found.clip;
};
const pose = (x: number, z = 0, turn = 0) => ({
  position: [x, 0, z] as [number, number, number],
  rotation: [0, turn, 0] as [number, number, number],
});
const source = { assetId: "model-1", clip: "Walk" };

/** An empty scene with a cube, and with one shot of ten seconds. */
let cubeId = "";
beforeEach(() => {
  const cube = { ...createPrimitive("cube"), name: "Cube" };
  cubeId = cube.id;
  const scene = insertObject(createEmptyScene(), cube);
  resetScene({
    ...scene,
    film: {
      ...scene.film,
      shots: [{ ...scene.film.shots[0], duration: 10 }],
    },
  });
  usePlayback.getState().update({ time: 0, playing: false });
  useTimeline.setState({ playbackSpeed: 1, loop: false });
  useSequenceView.setState({
    ...noTimelineSelection,
    hasFocus: false,
    snap: true,
  });
  clearClipboard();
});

function put(clips: Clip[], values: object = {}) {
  const track = {
    ...createTrack(clips[0].kind, "Track", cubeId, clips),
    ...values,
  };
  useScene.setState({
    sequence: { ...sequence(), tracks: [...sequence().tracks, track] },
  });
  return track;
}

/* Time */

test("timecodes are hours, minutes, seconds, and frames", () => {
  assert.equal(formatTimecode(0, 24), "00:00:00:00");
  assert.equal(formatTimecode(24 * 5 + 12, 24), "00:00:05:12");
  assert.equal(formatTimecode((3600 + 62) * 60 + 59, 60), "01:01:02:59");
  for (const fps of frameRates) {
    for (const frame of [0, 1, fps - 1, fps, 1234, 99_999]) {
      assert.equal(parseTimecode(formatTimecode(frame, fps), fps), frame);
    }
  }
  assert.equal(parseTimecode("2:12", 24), 60);
  assert.equal(parseTimecode("2.5", 24), 60);
  assert.equal(parseTimecode("1:30:00", 30), 90 * 30);
  // There is no frame 30 at 30 frames per second.
  assert.equal(parseTimecode("0:30", 30), null);
  assert.equal(parseTimecode("abc", 30), null);
  assert.equal(parseTimecode("", 30), null);
});

test("every frame survives the way to seconds and back", () => {
  for (const fps of frameRates) {
    for (let frame = 0; frame < 4000; frame += 7) {
      assert.equal(frameAt(toSeconds(frame, fps), fps), frame);
      assert.equal(toFrame(toSeconds(frame, fps), fps), frame);
    }
  }
});

test("a new frame rate keeps the seconds of everything", () => {
  const first = createAnimationClip({ start: 0, length: 45 }, source, {
    blendIn: 9,
    offset: 0.5,
  });
  const second = createAnimationClip({ start: 45, length: 100 }, source);
  const before: SequenceData = {
    ...emptySequence,
    duration: 300,
    range: { start: 30, end: 90 },
    tracks: [createTrack("animation", "A", null, [first, second])],
    markers: [],
  };
  for (const fps of frameRates) {
    const next = changeFrameRate(before, fps);
    assert.equal(next.duration, fps * 10);
    assert.deepEqual(next.range, { start: fps, end: fps * 3 });
    const [a, b] = next.tracks[0].clips as AnimationClip[];
    // Clips that touch still touch, also when a frame is between two others.
    assert.equal(clipEnd(a), b.start);
    assert.ok(Math.abs(toSeconds(a.length, fps) - 1.5) <= 0.5 / fps + 1e-9);
    assert.equal(a.offset, 0.5);
    assert.equal(a.blendIn, convertFrame(9, 30, fps));
  }
  // A clip never disappears.
  const tiny = {
    ...before,
    fps: 60 as const,
    tracks: [
      createTrack("event", "E", null, [
        createEventClip({ start: 1, length: 1 }, "custom"),
      ]),
    ],
  };
  assert.equal(changeFrameRate(tiny, 24).tracks[0].clips[0].length, 1);
});

test("the film is as long as its shots, or has its own length", async () => {
  assert.equal(filmDuration(useScene.getState()), 10);
  assert.equal(filmFrames(useScene.getState()), 300);
  await setDuration(30 * 45);
  assert.equal(filmDuration(useScene.getState()), 45);
  undo();
  assert.equal(filmDuration(useScene.getState()), 10);
  redo();
  await setDuration(null);
  assert.equal(filmDuration(useScene.getState()), 10);
});

test("a shorter film asks when clips would be cut off", async () => {
  const track = put([createAnimationClip({ start: 100, length: 100 }, source)]);
  const answer = async (value: { action: string; text: string } | null) => {
    await Promise.resolve();
    const { question } = useUi.getState();
    assert.ok(question, "the user is asked");
    assert.match(question.content.text, /One clip goes on/);
    question.answer(value);
  };
  await Promise.all([setDuration(150), answer(null)]);
  assert.equal(sequence().duration, null);
  await Promise.all([
    setDuration(150),
    answer({ action: "shorten", text: "" }),
  ]);
  assert.equal(sequence().duration, 150);
  // The clip is still there with its whole length.
  assert.equal(clipOf(track.clips[0].id).length, 100);
});

/* Tracks */

test("tracks can be added, renamed, copied, and deleted", () => {
  select([cubeId]);
  const id = addTrack("motion");
  assert.ok(id);
  assert.equal(sequence().tracks[0].name, "Cube motion");
  assert.equal(sequence().tracks[0].objectId, cubeId);
  addTrack("event");
  addTrack("environment");
  assert.equal(sequence().tracks.length, 3);

  renameTrack(id, "  Path ");
  assert.equal(sequence().tracks[0].name, "Path");
  addMotion(cubeId, id);
  duplicateTrack(id);
  const [first, copy] = sequence().tracks;
  assert.notEqual(copy.id, first.id);
  assert.notEqual(copy.clips[0].id, first.clips[0].id);
  assert.equal(copy.objectId, cubeId);

  const count = entries();
  deleteTrack(id);
  assert.equal(sequence().tracks.length, 3);
  undo();
  assert.equal(sequence().tracks.length, 4);
  assert.equal(entries(), count);
  redo();
  assert.equal(sequence().tracks.length, 3);
});

test("a track needs an object that fits", () => {
  select([]);
  assert.equal(addTrack("motion"), null);
  select([cubeId]);
  assert.equal(addTrack("light"), null);
  assert.equal(addTrack("animation"), null);
  assert.equal(sequence().tracks.length, 0);
});

test("tracks keep their order, and groups stay together", () => {
  select([cubeId]);
  const ids = (["motion", "visibility", "event"] as const).map(
    (kind) => addTrack(kind) ?? "",
  );
  const order = () => sequence().tracks.map(({ id }) => ids.indexOf(id));
  assert.deepEqual(order(), [0, 1, 2]);
  moveTrackBy(ids[0], 1);
  assert.deepEqual(order(), [1, 0, 2]);
  moveTrackBy(ids[0], -1);
  assert.deepEqual(order(), [0, 1, 2]);

  groupTracksOf(ids[0]);
  const [group] = sequence().groups;
  assert.equal(group.name, "Cube");
  assert.deepEqual(
    sequence().tracks.map(({ groupId }) => groupId),
    [group.id, group.id, null],
  );
  ungroup(group.id);
  assert.equal(sequence().groups.length, 0);
  undo();
  assert.equal(sequence().groups.length, 1);
  deleteTrack(ids[0]);
  deleteTrack(ids[1]);
  assert.equal(sequence().groups.length, 0, "an empty group goes away");
});

test("a locked track cannot change", () => {
  const track = put([createVisibilityClip({ start: 0, length: 30 }, false)]);
  const [clip] = track.clips;
  toggleTrackFlag(track.id, "locked");
  const before = sequence();
  selectClips([clip.id]);
  patchClip(clip.id, { start: 10 }, "Move");
  setClipEdge(clip.id, "end", 10);
  nudgeClips(5);
  duplicateClips();
  deleteTimelineSelection();
  goToFrame(10);
  splitAtPlayhead();
  renameTrack(track.id, "New");
  deleteTrack(track.id);
  assert.equal(sequence(), before);
  toggleTrackFlag(track.id, "locked");
  nudgeClips(5);
  assert.equal(clipOf(clip.id).start, 5);
});

test("asking for the state of a command changes nothing", () => {
  // Buttons ask after every change, so a message here would never end.
  const track = put([createVisibilityClip({ start: 0, length: 30 }, false)], {
    locked: true,
  });
  selectClips([track.clips[0].id]);
  goToFrame(10);
  const stores = [useUi, useScene, useSequenceView, usePlayback, useHistory];
  const before = stores.map((store) => store.getState());
  for (const hasFocus of [false, true]) {
    useSequenceView.setState({ hasFocus });
    before[2] = useSequenceView.getState();
    for (const [id, command] of commands) {
      command.isDisabled?.();
      command.isActive?.();
      command.isAvailable?.();
      stores.forEach((store, index) =>
        assert.equal(store.getState(), before[index], id),
      );
    }
  }
  splitAtPlayhead();
  assert.match(useUi.getState().message?.text ?? "", /^Unlock/);
});

/* Clips */

test("clips move together and stop at the start", () => {
  const a = createAnimationClip({ start: 10, length: 20 }, source);
  const b = createAnimationClip({ start: 50, length: 20 }, source);
  put([a, b]);
  const moved = moveClips(sequence(), [a.id, b.id], -30);
  assert.equal(findClip(moved, a.id)?.clip.start, 0);
  assert.equal(findClip(moved, b.id)?.clip.start, 40);
});

test("a trimmed animation shows the same pose at every frame", () => {
  const clip = createAnimationClip({ start: 30, length: 60 }, source, {
    speed: 2,
    offset: 0.25,
  });
  const next = trimClip(clip, "start", 45, 30) as AnimationClip;
  assert.equal(next.start, 45);
  assert.equal(clipEnd(next), clipEnd(clip));
  assert.equal(next.offset, 0.25 + 0.5 * 2);
  // Going to the left can reach before the start of the source.
  assert.equal((trimClip(clip, "start", 15, 30) as AnimationClip).offset, -0.75);
  // A clip always has one frame.
  assert.equal(trimClip(clip, "start", 500, 30).length, 1);
  assert.equal(trimClip(clip, "end", 0, 30).length, 1);
  assert.equal(trimClip(clip, "start", -20, 30).start, 0);
});

test("splitting keeps the time and the values of both parts", () => {
  const walk = createAnimationClip({ start: 0, length: 60 }, source, {
    blendIn: 6,
    blendOut: 8,
  });
  const [a, b] = splitClip(walk, 20, 30) as [AnimationClip, AnimationClip];
  assert.deepEqual([a.start, a.length, b.start, b.length], [0, 20, 20, 40]);
  assert.notEqual(a.id, b.id);
  assert.deepEqual([a.blendIn, a.blendOut, b.blendIn, b.blendOut], [6, 0, 0, 8]);
  assert.ok(Math.abs(b.offset - 20 / 30) < 1e-9);

  const move = createMotionClip({ start: 0, length: 60 }, pose(0), pose(6), {
    easing: "linear",
  });
  const [c, d] = splitClip(move, 20, 30) as [MotionClip, MotionClip];
  assert.ok(Math.abs(c.to.position[0] - 2) < 1e-9);
  assert.deepEqual(c.to, d.from);
  assert.equal(d.to.position[0], 6);

  const dark = createEnvironmentClip(
    { start: 0, length: 10 },
    "exposure",
    1,
    0,
    "linear",
  );
  const parts = splitClip(dark, 5, 30);
  assert.ok(parts?.[0].kind === "environment" && parts[0].to === 0.5);

  assert.equal(splitClip(walk, 0, 30), null);
  assert.equal(splitClip(walk, 60, 30), null);
});

test("splitting and trimming at the playhead are single steps", () => {
  const track = put([createAnimationClip({ start: 0, length: 90 }, source)]);
  const [clip] = track.clips;
  goToFrame(30);
  splitAtPlayhead();
  assert.equal(sequence().tracks[0].clips.length, 2);
  assert.equal(entries(), 1);
  assert.equal(view().clipIds.length, 1);
  goToFrame(60);
  trimToPlayhead("end");
  assert.equal(clipEnd(sequence().tracks[0].clips[1]), 60);
  undo();
  undo();
  assert.deepEqual(sequence().tracks[0].clips, [clip]);
});

test("copies keep their distances and need a track that fits", () => {
  const a = createAnimationClip({ start: 10, length: 20 }, source);
  const b = createAnimationClip({ start: 50, length: 20 }, source);
  const track = put([a, b]);
  selectClips([a.id, b.id]);
  copyClips();
  goToFrame(100);
  pasteClips();
  const starts = () => sequence().tracks[0].clips.map(({ start }) => start);
  assert.deepEqual(starts(), [10, 50, 100, 140]);
  assert.equal(view().clipIds.length, 2, "the new clips are selected");
  duplicateClips();
  assert.deepEqual(starts(), [10, 50, 100, 140, 160, 200]);

  selectClips([a.id]);
  cutClips();
  assert.equal(findClip(sequence(), a.id), null);
  // The track is gone, and a track of another kind cannot take the clip.
  const count = sequence().tracks.length;
  deleteTrack(track.id);
  const other = addEvent();
  assert.ok(other);
  pasteClips();
  assert.equal(sequence().tracks.length, count);
  assert.equal(sequence().tracks[0].clips.length, 1);
});

test("one selected track of the same kind takes the copies", () => {
  const move = createMotionClip({ start: 0, length: 30 }, pose(0), pose(1));
  put([move]);
  const other = put([
    createMotionClip({ start: 0, length: 5 }, pose(0), pose(1)),
  ]);
  selectClips([move.id]);
  copyClips();
  selectTrack(other.id);
  goToFrame(60);
  pasteClips();
  assert.equal(sequence().tracks[0].clips.length, 1);
  assert.equal(sequence().tracks[1].clips.length, 2);
});

test("clips can be selected one by one, as a range, and all together", () => {
  const first = put(
    [0, 40, 80].map((start) =>
      createAnimationClip({ start, length: 20 }, source),
    ),
  );
  const second = put(
    [0, 40, 80].map((start) =>
      createVisibilityClip({ start, length: 20 }, true),
    ),
  );
  selectClips([first.clips[0].id]);
  toggleClip(second.clips[2].id);
  assert.equal(view().clipIds.length, 2);
  toggleClip(second.clips[2].id);
  selectClipRange(second.clips[1].id);
  assert.deepEqual(
    new Set(view().clipIds),
    new Set([...first.clips.slice(0, 2), ...second.clips.slice(0, 2)].map(({ id }) => id)),
  );
  selectAllClips();
  assert.equal(view().clipIds.length, 6);
  assert.equal(entries(), 0, "selecting is not an undo step");

  const { rows } = buildRows(sequence(), [], "medium");
  const row = rows[1];
  assert.equal(
    clipsInBox(rows, { top: row.top + 2, bottom: row.top + 4, from: 30, to: 90 })
      .length,
    2,
  );
});

test("clips only move to tracks of the same kind", () => {
  const a = createAnimationClip({ start: 0, length: 20 }, source);
  const first = put([a]);
  const middle = put([createVisibilityClip({ start: 0, length: 5 }, true)]);
  const last = put([createAnimationClip({ start: 0, length: 5 }, source)]);
  const plan = (target: typeof first, isFree = true) =>
    moveTargets(
      sequence(),
      [{ track: first, clip: a }],
      first,
      target,
      () => isFree,
    );
  assert.equal(plan(middle), null);
  assert.equal(plan(last)?.get(a.id), last.id);
  assert.equal(plan(last, false), null);
  const moved = moveClips(sequence(), [a.id], 10, plan(last) ?? undefined);
  assert.equal(moved.tracks[0].clips.length, 0);
  assert.equal(moved.tracks[2].clips.length, 2);
});

/* Snapping and rows */

test("edges snap to the closest frame inside of the distance", () => {
  const frames = [0, 100, 150];
  assert.deepEqual(snapEdges([20, 60], 38, frames, 5), { change: 40, at: 100 });
  assert.deepEqual(snapEdges([20], 38, frames, 5), { change: 38, at: null });
  assert.deepEqual(snapEdges([20], 38.4, [], 5), { change: 38, at: null });
  // Zoomed out, the same pixels are more frames.
  assert.deepEqual(snapEdges([20], 70, frames, 12), { change: 80, at: 100 });
});

test("the timeline offers cuts, markers, clips, and the range", () => {
  const track = put([createVisibilityClip({ start: 33, length: 11 }, true)]);
  addMarker(77);
  setRange({ start: 20, end: 200 });
  const all = snapFrames(useScene.getState(), 55);
  for (const frame of [0, 33, 44, 55, 77, 20, 200, 300]) {
    assert.ok(all.includes(frame), `${frame}`);
  }
  const others = snapFrames(
    useScene.getState(),
    null,
    new Set([track.clips[0].id]),
  );
  assert.ok(!others.includes(33) && !others.includes(55));
});

test("rows skip closed groups and tracks outside of the screen", () => {
  for (let index = 0; index < 60; index += 1) {
    put([createVisibilityClip({ start: 0, length: 10 }, true)]);
  }
  groupTracksOf(sequence().tracks[0].id);
  const [group] = sequence().groups;
  const open = buildRows(sequence(), [], "small");
  assert.equal(open.rows.length, 62);
  assert.ok(visibleRows(open.rows, 0, 200).length < 10);
  assert.equal(rowAt(open.rows, 45)?.type, "group");
  assert.equal(buildRows(sequence(), [group.id], "small").rows.length, 2);
  assert.ok(rulerStep(4, 30) * 4 >= 84);
  assert.ok(rulerStep(0.02, 60) * 0.02 >= 84);
});

/* Markers */

test("markers can be added, changed, copied, moved, and visited", () => {
  const id = addMarker(60, "dialogue");
  changeMarker(id, { name: "Hello", color: "#ff0000", notes: "Hi" }, "Change");
  addMarker(30, "sceneStart");
  assert.deepEqual(
    sequence().markers.map(({ frame }) => frame),
    [30, 60],
  );
  goToMarker(1);
  assert.equal(playheadFrame(), 30);
  goToMarker(1);
  assert.equal(playheadFrame(), 60);
  goToMarker(-1);
  assert.equal(playheadFrame(), 30);
  duplicateMarker(id);
  assert.equal(sequence().markers.length, 3);
  assert.equal(sequence().markers[2].name, "Hello");
  deleteMarker(id);
  assert.equal(sequence().markers.length, 2);
  undo();
  assert.equal(sequence().markers.length, 3);
});

/* Playback */

test("the playhead steps by whole frames and stops at both ends", () => {
  stepFrame(1);
  assert.equal(usePlayback.getState().time, 1 / 30);
  stepFrame(-1);
  stepFrame(-1);
  assert.equal(usePlayback.getState().time, 0);
  goToEnd();
  assert.equal(usePlayback.getState().time, 10);
  stepFrame(1);
  assert.equal(usePlayback.getState().time, 10);
  goToFrame(1e9);
  assert.equal(usePlayback.getState().time, 10);
});

test("playback uses the range, the speed, and the loop", () => {
  setRange({ start: 30, end: 90 });
  assert.deepEqual(playSpan(useScene.getState()), { start: 1, end: 3 });
  togglePlayback();
  assert.equal(usePlayback.getState().time, 1);
  const { tick } = usePlayback.getState();
  tick(0.5);
  assert.equal(usePlayback.getState().time, 1.5);
  useTimeline.getState().setPlaybackSpeed(2);
  tick(0.5);
  assert.equal(usePlayback.getState().time, 2.5);
  assert.equal(filmDuration(useScene.getState()), 10, "speed is only a view");
  tick(0.5);
  assert.equal(usePlayback.getState().time, 3);
  assert.equal(usePlayback.getState().playing, false);

  useTimeline.getState().setLoop(true);
  restartPlayback();
  tick(1.25);
  assert.equal(usePlayback.getState().time, 1.5);
  assert.ok(usePlayback.getState().playing);
  stopPlayback();
  assert.equal(usePlayback.getState().time, 1);
  assert.equal(entries(), 1, "only the range is an undo step");
});

test("pausing stops on a whole frame", () => {
  togglePlayback();
  usePlayback.getState().tick(0.512);
  togglePlayback();
  assert.equal(usePlayback.getState().time, 15 / 30);
});

test("a range that is outside of a shorter film has no effect", () => {
  setRange({ start: 200, end: 280 });
  const [shot] = useScene.getState().film.shots;
  setShotDuration(shot.id, 5);
  assert.deepEqual(playSpan(useScene.getState()), { start: 0, end: 5 });
  goToFrame(30);
  setRangeEdge("end");
  assert.deepEqual(sequence().range, { start: 0, end: 30 });
});

test("the edges of clips and shots can be visited", () => {
  put([createVisibilityClip({ start: 12, length: 30 }, true)]);
  goToClipEdge(1);
  assert.equal(playheadFrame(), 12);
  goToClipEdge(1);
  assert.equal(playheadFrame(), 42);
  goToClipEdge(1);
  assert.equal(playheadFrame(), 300);
});

/* History */

test("a drag is one undo step, and Escape leaves nothing behind", () => {
  const track = put([createAnimationClip({ start: 0, length: 20 }, source)]);
  const before = sequence();
  const [clip] = track.clips;
  const drag = (frames: number) =>
    editSequence("Move", moveClips(before, [clip.id], frames));

  beginGesture("Move clip");
  for (let frames = 1; frames <= 30; frames += 1) drag(frames);
  endGesture();
  assert.equal(entries(), 1);
  assert.equal(clipOf(clip.id).start, 30);
  undo();
  assert.equal(clipOf(clip.id).start, 0);

  beginGesture("Move clip");
  drag(12);
  cancelGesture();
  assert.equal(clipOf(clip.id).start, 0);
  assert.equal(entries(), 0);
});

test("all changes of the timeline can be undone and redone", async () => {
  const start = useScene.getState();
  const motion = addMotion(cubeId);
  assert.ok(motion);
  addVisibility(cubeId);
  addMarker(10);
  patchClip(motion, { easing: "inOut" }, "Ease");
  setFrameRate(24);
  await setDuration(24 * 60);
  const [shot] = useScene.getState().film.shots;
  setShotDuration(shot.id, 7);
  const end = useScene.getState();
  const count = entries();
  assert.equal(count, 7);
  for (let index = 0; index < count; index += 1) undo();
  assert.deepEqual(sequence(), start.sequence);
  assert.deepEqual(useScene.getState().film, start.film);
  for (let index = 0; index < count; index += 1) redo();
  assert.deepEqual(sequence(), end.sequence);
  assert.deepEqual(useScene.getState().film, end.film);
});

/* Objects and shots */

test("a deleted object takes its tracks along, and undo returns both", async () => {
  addMotion(cubeId);
  addEvent();
  await deleteWithCameras([cubeId]);
  assert.equal(sequence().tracks.length, 1);
  undo();
  assert.equal(sequence().tracks.length, 2);
  assert.equal(sequence().tracks[0].objectId, cubeId);
});

test("a copied object moves on its own, next to the first one", () => {
  const id = addMotion(cubeId);
  assert.ok(id);
  select([cubeId]);
  duplicateSelection();
  const [first, copy] = sequence().tracks;
  assert.notEqual(copy.objectId, first.objectId);
  assert.notEqual(copy.clips[0].id, first.clips[0].id);
  const [a, b] = [first.clips[0], copy.clips[0]] as MotionClip[];
  assert.equal(b.from.position[0] - a.from.position[0], 1);
  assert.equal(b.to.position[0] - a.to.position[0], 1);
});

test("the shots in the timeline are the shots of the film", () => {
  const scene = useScene.getState();
  const [shot] = scene.film.shots;
  useScene.setState({
    film: {
      ...scene.film,
      shots: [
        { ...shot, duration: 2 },
        { ...shot, id: "second", duration: 3.5 },
      ],
    },
  });
  assert.deepEqual(cutFrames(useScene.getState()), [0, 60, 165]);
  moveShot("second", 0);
  assert.deepEqual(cutFrames(useScene.getState()), [0, 105, 165]);
  undo();
  assert.deepEqual(cutFrames(useScene.getState()), [0, 60, 165]);
});

/* Shortcuts */

function press(key: string, values: Partial<KeyboardEvent> = {}) {
  return findShortcut({
    key,
    code: "",
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...values,
  } as KeyboardEvent);
}

test("shared shortcuts belong to the timeline only while it is used", () => {
  const isMac = /Mac/.test(navigator.platform);
  const mod = isMac ? { metaKey: true } : { ctrlKey: true };
  select([cubeId]);
  assert.equal(press("Delete"), "object.delete");
  assert.equal(press("d", mod), "object.duplicate");
  assert.equal(press("Escape"), "object.deselect");
  assert.equal(press("c", mod), undefined, "copying text still works");

  useSequenceView.setState({ hasFocus: true });
  // An empty timeline must not delete the selected object.
  assert.equal(press("Delete"), "clip.delete");
  assert.equal(press("d", mod), "clip.duplicate");
  assert.equal(press("c", mod), "clip.copy");
  assert.equal(press("v", mod), "clip.paste");
  assert.equal(press("Escape"), "object.deselect");
  put([createVisibilityClip({ start: 0, length: 5 }, true)]);
  selectAllClips();
  assert.equal(press("Escape"), "clip.deselect");
  assert.equal(press("ArrowRight"), "playback.stepForward");
  assert.equal(press("Home"), "playback.start");
  assert.equal(press("End"), "playback.end");
  assert.equal(press(" "), "playback.toggle");
  assert.equal(press("z", mod), "edit.undo");
});

test("every kind of track has a clip that belongs to it", () => {
  const place = { start: 0, length: 10 };
  const clips = [
    createAnimationClip(place, source),
    createMotionClip(place, pose(0), pose(1)),
    createVisibilityClip(place, true),
    createLightClip(place, { property: "enabled", value: true }),
    createEnvironmentClip(place, "exposure", 1, 2),
    createEventClip(place, "sound"),
  ];
  assert.deepEqual(new Set(clips.map(({ kind }) => kind)), new Set(trackKinds));
});
