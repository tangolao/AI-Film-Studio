import { Euler, Quaternion, Vector3 } from "three";
import type { ModelAsset } from "../assets/types";
import { deleteShot } from "../cinema/actions";
import { edit } from "../history/history";
import { select, selectedIds } from "../scene/selection";
import type { ObjectId, SceneObject } from "../scene/types";
import { findAsset } from "../store/useAssetStore";
import { useEditor } from "../store/useEditorStore";
import { usePlayback } from "../store/usePlaybackStore";
import { useScene } from "../store/useSceneStore";
import {
  noTimelineSelection,
  useSequenceView,
  type MotionHandle,
} from "../store/useSequenceView";
import { currentDuration } from "../store/useTimelineStore";
import { useUi } from "../store/useUiStore";
import { canPlay } from "./compatibility";
import {
  clipEnd,
  environmentValue,
  lightAt,
  objectMotion,
  ownVisibleAt,
  pathRotation,
  poseFrom,
  poseOfObject,
} from "./evaluate";
import {
  changeClips,
  changeFrameRate,
  contentEnd,
  copyClip,
  copyTrack,
  findClip,
  findClips,
  groupTracks,
  insertClips,
  insertTracks,
  moveTracks,
  patchMarker,
  patchTracks,
  removeClips,
  removeTracks,
  splitClips,
  trimClip,
  ungroupTracks,
  withMarkers,
  type FoundClip,
} from "./operations";
import { canHaveTrack } from "./problems";
import { cutFrames } from "./snap";
import {
  filmFrames,
  formatLength,
  frameAt,
  MAX_SECONDS,
  toFrame,
  toSeconds,
} from "./time";
import type {
  AnimationClip,
  Clip,
  EnvironmentProperty,
  FrameRate,
  FrameRange,
  LightProperty,
  Marker,
  MarkerCategory,
  MotionPose,
  SequenceData,
  Track,
  TrackKind,
} from "./types";
import {
  createAnimationClip,
  createEnvironmentClip,
  createEventClip,
  createLightClip,
  createMarker,
  createMotionClip,
  createTrack,
  createVisibilityClip,
  sequenceLimits,
  trackNames,
  trackTitle,
} from "./values";

/* Everything the user can do in the timeline. */

const notify = (text: string) => useUi.getState().notify(text);
const sequence = () => useScene.getState().sequence;
const now = () => usePlayback.getState().time;

/** The frame at the playhead. */
export function playheadFrame() {
  return frameAt(now(), sequence().fps);
}

/** Changes the timeline and records one undo step. */
export function editSequence(
  label: string,
  next: SequenceData,
  options?: { mergeKey?: string; selection?: ObjectId[] },
) {
  edit(label, { ...useScene.getState(), sequence: next }, options);
  const end = currentDuration();
  if (now() > end) usePlayback.getState().update({ time: end });
}

const lockedText = (track: Track) => `Unlock ${track.name} to change it.`;

/** Finds a track that can change, or tells the user why it cannot. */
function editableTrack(id: string | null): Track | null {
  const track = sequence().tracks.find((item) => item.id === id);
  if (!track) return null;
  if (!track.locked) return track;
  notify(lockedText(track));
  return null;
}

/* Selection */

/** Selects clips, and nothing else in the timeline. */
export function selectClips(clipIds: string[], showInspector = true) {
  const { handle, update } = useSequenceView.getState();
  update({
    ...noTimelineSelection,
    clipIds,
    handle: handle && clipIds.includes(handle.clipId) ? handle : null,
  });
  if (showInspector && clipIds.length > 0) showTimelineTab();
}

export function toggleClip(id: string) {
  const { clipIds } = useSequenceView.getState();
  selectClips(
    clipIds.includes(id)
      ? clipIds.filter((item) => item !== id)
      : [...clipIds, id],
  );
}

/** Selects from the last clip to this one, over time and tracks. */
export function selectClipRange(id: string) {
  const { tracks } = sequence();
  const anchor = findClip(sequence(), useSequenceView.getState().clipIds[0]);
  const target = findClip(sequence(), id);
  if (!anchor || !target) return selectClips([id]);
  const rows = [anchor, target].map(({ track }) => tracks.indexOf(track));
  const [top, bottom] = [Math.min(...rows), Math.max(...rows)];
  const from = Math.min(anchor.clip.start, target.clip.start);
  const to = Math.max(clipEnd(anchor.clip), clipEnd(target.clip));
  const ids = tracks.slice(top, bottom + 1).flatMap(({ clips }) =>
    clips
      .filter((clip) => clip.start < to && clipEnd(clip) > from)
      .map((clip) => clip.id),
  );
  selectClips([anchor.clip.id, ...ids.filter((item) => item !== anchor.clip.id)]);
}

export function selectTrack(trackId: string) {
  useSequenceView.getState().update({ ...noTimelineSelection, trackId });
  showTimelineTab();
}

export function selectMarker(markerId: string) {
  useSequenceView.getState().update({ ...noTimelineSelection, markerId });
  showTimelineTab();
}

export function selectShot(shotId: string) {
  useSequenceView.getState().update({ ...noTimelineSelection, shotId });
  showTimelineTab();
}

export function clearTimelineSelection() {
  useSequenceView.getState().update(noTimelineSelection);
}

export function selectAllClips() {
  selectClips(
    sequence().tracks.flatMap(({ clips }) => clips.map(({ id }) => id)),
  );
}

export function showTimelineTab() {
  useEditor.getState().update({ inspectorTab: "timeline" });
}

/** The selected clips that still exist, for example after an undo. */
export function selectedClips(): FoundClip[] {
  return findClips(sequence(), useSequenceView.getState().clipIds);
}

/** The selected clips that can change. */
export function editableClips(): FoundClip[] {
  return selectedClips().filter(({ track }) => !track.locked);
}

export function selectObjectOfTrack(id: string) {
  const track = sequence().tracks.find((item) => item.id === id);
  if (track?.objectId) select([track.objectId]);
}

/* Tracks */

function objectName(id: ObjectId | null) {
  return id ? useScene.getState().objects[id]?.name : undefined;
}

function trackName(kind: TrackKind, objectId: ObjectId | null) {
  const { tracks } = sequence();
  const wanted = trackTitle(kind, objectName(objectId) ?? "");
  let name = wanted;
  let number = 2;
  while (tracks.some((track) => track.name === name)) {
    name = `${wanted} ${number}`;
    number += 1;
  }
  return name;
}

/** Puts new tracks after the last track of the same object. */
function placeForTrack({ tracks }: SequenceData, objectId: ObjectId | null) {
  const last = objectId
    ? tracks.findLastIndex((track) => track.objectId === objectId)
    : -1;
  return last < 0 ? tracks.length : last + 1;
}

/** The object that a new track belongs to: the selected one that fits. */
export function objectForTrack(kind: TrackKind): SceneObject | null {
  const { objects } = useScene.getState();
  const id = selectedIds().findLast((item) => canHaveTrack(objects[item], kind));
  return id ? objects[id] : null;
}

const needsObject = (kind: TrackKind) =>
  kind !== "environment" && kind !== "event";

export function addTrack(
  kind: TrackKind,
  objectId = needsObject(kind) ? (objectForTrack(kind)?.id ?? null) : null,
): string | null {
  if (needsObject(kind) && !objectId) {
    notify(
      kind === "light"
        ? "Select a light first."
        : kind === "animation"
          ? "Select an imported model first."
          : "Select an object first.",
    );
    return null;
  }
  const current = sequence();
  if (current.tracks.length >= sequenceLimits.tracks) {
    notify(`A film can have ${sequenceLimits.tracks} tracks.`);
    return null;
  }
  const track = createTrack(kind, trackName(kind, objectId), objectId);
  editSequence(
    `Add track ${track.name}`,
    insertTracks(current, [track], placeForTrack(current, objectId)),
  );
  selectTrack(track.id);
  return track.id;
}

export function renameTrack(id: string, name: string) {
  const text = name.trim().slice(0, 200);
  const track = editableTrack(id);
  if (track && text) {
    editSequence(
      `Rename track ${track.name} to ${text}`,
      patchTracks(sequence(), [id], { name: text }),
    );
  }
}

export function duplicateTrack(id: string) {
  const current = sequence();
  const index = current.tracks.findIndex((track) => track.id === id);
  if (index < 0) return;
  const copy = copyTrack(current.tracks[index]);
  editSequence(
    `Duplicate track ${current.tracks[index].name}`,
    insertTracks(current, [copy], index + 1),
  );
  selectTrack(copy.id);
}

export function deleteTrack(id: string) {
  const track = editableTrack(id);
  if (!track) return;
  editSequence(`Delete track ${track.name}`, removeTracks(sequence(), [id]));
  clearTimelineSelection();
}

/** Moves a track one row, or before another one. */
export function moveTrack(
  id: string,
  beforeId: string | null,
  groupId: string | null,
) {
  const track = editableTrack(id);
  if (!track || beforeId === id) return;
  editSequence(
    `Move track ${track.name}`,
    moveTracks(sequence(), [id], beforeId, groupId),
  );
}

export function moveTrackBy(id: string, step: 1 | -1) {
  const { tracks } = sequence();
  const index = tracks.findIndex((track) => track.id === id);
  const neighbor = tracks[index + step];
  if (index < 0 || !neighbor) return;
  // Going down means going before the track after the neighbor.
  const before = step < 0 ? neighbor : tracks[index + 2];
  moveTrack(id, before?.id ?? null, neighbor.groupId);
}

const flagLabels = {
  muted: ["Mute", "Unmute"],
  solo: ["Solo", "End solo of"],
  locked: ["Lock", "Unlock"],
} as const;
export type TrackFlag = keyof typeof flagLabels;

export function setTrackFlag(ids: string[], flag: TrackFlag, value: boolean) {
  const [on, off] = flagLabels[flag];
  const names = sequence().tracks.filter(({ id }) => ids.includes(id));
  editSequence(
    `${value ? on : off} ${names.length === 1 ? names[0].name : `${names.length} tracks`}`,
    patchTracks(sequence(), ids, { [flag]: value }),
  );
}

export function toggleTrackFlag(id: string, flag: TrackFlag) {
  const track = sequence().tracks.find((item) => item.id === id);
  if (track) setTrackFlag([id], flag, !track[flag]);
}

export function setTrackObject(id: string, objectId: ObjectId) {
  const track = editableTrack(id);
  if (!track) return;
  editSequence(
    `Connect ${track.name} with ${objectName(objectId)}`,
    patchTracks(sequence(), [id], { objectId }),
  );
}

/** Groups all tracks of one object, or only the given tracks. */
export function groupTracksOf(id: string) {
  const current = sequence();
  const track = current.tracks.find((item) => item.id === id);
  if (!track) return;
  const ids = current.tracks
    .filter(
      (item) =>
        item.id === id ||
        (track.objectId !== null &&
          item.objectId === track.objectId &&
          item.groupId === null),
    )
    .map((item) => item.id);
  const name = objectName(track.objectId) ?? "Group";
  editSequence(`Group tracks of ${name}`, groupTracks(current, ids, name));
}

export function ungroup(groupId: string) {
  editSequence("Ungroup tracks", ungroupTracks(sequence(), groupId));
}

export function renameGroup(groupId: string, name: string) {
  const text = name.trim().slice(0, 200);
  const current = sequence();
  if (!text) return;
  editSequence(`Rename group to ${text}`, {
    ...current,
    groups: current.groups.map((group) =>
      group.id === groupId ? { ...group, name: text } : group,
    ),
  });
}

export function setTrackGroup(id: string, groupId: string | null) {
  const track = editableTrack(id);
  if (!track) return;
  const { tracks } = sequence();
  const last = tracks.findLastIndex((item) => item.groupId === groupId);
  const before = groupId ? tracks[last + 1] : tracks[tracks.indexOf(track) + 1];
  editSequence(
    groupId ? `Add ${track.name} to a group` : `Take ${track.name} out of its group`,
    moveTracks(sequence(), [id], before?.id ?? null, groupId),
  );
}

export function toggleClosed(id: string) {
  const { closedIds, update } = useSequenceView.getState();
  update({
    closedIds: closedIds.includes(id)
      ? closedIds.filter((item) => item !== id)
      : [...closedIds, id],
  });
}

/* Adding clips */

/** The track that takes new clips of an object. */
function trackFor(
  kind: TrackKind,
  objectId: ObjectId | null,
  trackId: string | null,
) {
  if (trackId) return editableTrack(trackId);
  return (
    sequence().tracks.find(
      (item) => item.kind === kind && item.objectId === objectId && !item.locked,
    ) ?? null
  );
}

/** The first frame from here on that is not inside of a clip. */
function firstFreeFrame(clips: Clip[], frame: number) {
  let free = frame;
  for (const clip of [...clips].sort((a, b) => a.start - b.start)) {
    if (clip.start <= free && clipEnd(clip) > free) free = clipEnd(clip);
  }
  return free;
}

/** Adds a clip to a track of its kind, and makes the track when needed. */
function addClip(
  clip: Clip,
  objectId: ObjectId | null,
  trackId: string | null = null,
) {
  let current = sequence();
  let track = trackFor(clip.kind, objectId, trackId);
  if (trackId && !track) return null;
  if (!track) {
    track = createTrack(clip.kind, trackName(clip.kind, objectId), objectId);
    current = insertTracks(current, [track], placeForTrack(current, objectId));
  }
  editSequence(
    `Add ${clip.name}${objectName(objectId) ? ` to ${objectName(objectId)}` : ""}`,
    insertClips(current, [{ trackId: track.id, clip }]),
  );
  selectClips([clip.id]);
  return clip.id;
}

function modelOf(objectId: ObjectId | null): ModelAsset | null {
  const asset = objectId && useScene.getState().objects[objectId]?.asset;
  const found = asset ? findAsset(asset.id) : undefined;
  return found?.type === "model" ? found : null;
}

/** If an object can play an animation of a model. */
export function canAnimate(objectId: ObjectId | null, assetId: string) {
  const [source, target] = [findAsset(assetId), modelOf(objectId)];
  return source?.type === "model" && target !== null && canPlay(source, target);
}

/** Without a start, the clip goes after the one at the playhead. */
export function addAnimation(
  objectId: ObjectId | null,
  source: AnimationClip["source"],
  { start, trackId }: { start?: number; trackId?: string } = {},
) {
  const asset = findAsset(source.assetId);
  if (!objectId || asset?.type !== "model") return null;
  if (!canAnimate(objectId, source.assetId)) {
    notify(`The bones of ${asset.name} do not fit ${objectName(objectId)}.`);
    return null;
  }
  const info = asset.model.clips.find(({ name }) => name === source.clip);
  const { fps } = sequence();
  const track = trackFor("animation", objectId, trackId ?? null);
  return addClip(
    createAnimationClip(
      {
        start: start ?? firstFreeFrame(track?.clips ?? [], playheadFrame()),
        length: toFrame(info?.duration || 1, fps),
      },
      source,
    ),
    objectId,
    trackId,
  );
}

const DEFAULT_SECONDS = 2;
const defaultPlace = () => ({
  start: playheadFrame(),
  length: DEFAULT_SECONDS * sequence().fps,
});

/** The distance of a new movement, in meters. */
const FIRST_STEP = 2;

/** Moves an object forward from where it is at the playhead. */
export function addMotion(objectId: ObjectId, trackId?: string) {
  const scene = useScene.getState();
  const from = poseOfObject(scene, objectId, now());
  const forward = new Vector3(0, 0, FIRST_STEP);
  const { camera, light } = scene.objects[objectId];
  if (camera || light) forward.negate();
  const motion = objectMotion(scene, objectId, now());
  forward
    .applyQuaternion(
      motion?.quaternion ??
        new Quaternion().setFromEuler(new Euler(...from.rotation)),
    )
    .setY(0);
  if (forward.lengthSq() < 0.01) forward.set(0, 0, FIRST_STEP);
  forward.setLength(FIRST_STEP);
  const position = new Vector3(...from.position).add(forward).toArray();
  const place = defaultPlace();
  return addClip(
    createMotionClip(
      place,
      from,
      { position, rotation: from.rotation },
      { easing: "linear", turnIn: Math.round(sequence().fps / 4) },
    ),
    objectId,
    trackId,
  );
}

export function addVisibility(objectId: ObjectId, trackId?: string) {
  const isVisible = ownVisibleAt(useScene.getState(), objectId, now());
  return addClip(
    createVisibilityClip(defaultPlace(), !isVisible),
    objectId,
    trackId,
  );
}

export function addLightChange(
  objectId: ObjectId,
  property: LightProperty,
  trackId?: string,
) {
  const light = lightAt(useScene.getState(), objectId, now());
  if (!light) return null;
  const easing = "inOut";
  const clip = createLightClip(
    defaultPlace(),
    property === "enabled"
      ? { property, value: !light.enabled }
      : property === "intensity"
        ? { property, from: light.intensity, to: light.intensity * 0.3, easing }
        : { property, from: light.color, to: "#ff9a4d", easing },
  );
  return addClip(clip, objectId, trackId);
}

export function addEnvironmentChange(
  property: EnvironmentProperty,
  trackId?: string,
) {
  const { render, environment } = useScene.getState();
  const own =
    property === "exposure" ? render.exposure : environment.fog.density;
  const from = environmentValue(useScene.getState(), property, now()) ?? own;
  const to = property === "exposure" ? from * 0.5 : from * 2;
  return addClip(
    createEnvironmentClip(defaultPlace(), property, from, to),
    null,
    trackId,
  );
}

export function addEvent(category: MarkerCategory = "dialogue", trackId?: string) {
  return addClip(createEventClip(defaultPlace(), category), null, trackId);
}

/**
 * Copies the clip that an object plays all the time into the timeline, for the
 * whole film. The picture stays the same.
 */
export function moveAnimationToTimeline(objectId: ObjectId) {
  const scene = useScene.getState();
  const { animation, asset } = scene.objects[objectId] ?? {};
  if (!animation || asset?.source !== "library") return;
  addClip(
    createAnimationClip(
      { start: 0, length: filmFrames(scene) },
      { assetId: asset.id, clip: animation.clip },
      {
        speed: Math.max(sequenceLimits.speed[0], animation.speed),
        loop: animation.loop,
      },
    ),
    objectId,
  );
}

/* Changing clips */

export function patchClip(
  id: string,
  patch: Partial<Clip>,
  label: string,
  mergeKey?: string,
) {
  const found = findClip(sequence(), id);
  if (!found) return;
  if (found.track.locked) {
    notify(lockedText(found.track));
    return;
  }
  editSequence(
    `${label} of ${found.clip.name}`,
    changeClips(sequence(), [id], (clip) => ({ ...clip, ...patch }) as Clip),
    { mergeKey: mergeKey && `clip.${id}.${mergeKey}` },
  );
}

/** Moves the start or the end of a clip, with the rules of its kind. */
export function setClipEdge(id: string, edge: "start" | "end", frame: number) {
  const found = findClip(sequence(), id);
  if (!found || found.track.locked) return;
  editSequence(
    `Trim ${found.clip.name}`,
    changeClips(sequence(), [id], (clip) =>
      trimClip(clip, edge, frame, sequence().fps),
    ),
    { mergeKey: `clip.${id}.${edge}` },
  );
}

/** Gives an animation the length of its source at its speed. */
export function fitClipToSource(id: string) {
  const found = findClip(sequence(), id);
  if (found?.clip.kind !== "animation") return;
  const { source, speed } = found.clip;
  const asset = findAsset(source.assetId);
  const info =
    asset?.type === "model" &&
    asset.model.clips.find(({ name }) => name === source.clip);
  if (!info) return;
  patchClip(
    id,
    {
      offset: 0,
      length: Math.max(1, toFrame(info.duration / speed, sequence().fps)),
    },
    "Fit length",
  );
}

export function captureMotionPose(
  id: string,
  end: "from" | "to",
  source: "playhead" | "scene" | "previous",
) {
  const found = findClip(sequence(), id);
  const scene = useScene.getState();
  const objectId = found?.track.objectId;
  if (found?.clip.kind !== "motion" || !objectId || !scene.objects[objectId]) {
    return;
  }
  let pose: MotionPose;
  if (source === "scene") {
    const { position, rotation } = scene.objects[objectId].transform;
    pose = { position, rotation };
  } else if (source === "playhead") pose = poseOfObject(scene, objectId, now());
  else {
    // Where the object would be at this frame without this clip.
    const without = {
      ...scene,
      sequence: removeClips(scene.sequence, [id]),
    };
    pose = poseOfObject(
      without,
      objectId,
      toSeconds(found.clip.start, scene.sequence.fps),
    );
  }
  patchClip(id, { [end]: pose }, end === "from" ? "Set start" : "Set end");
}

/**
 * Shows the controls for one end of a movement. The playhead goes there too, so
 * the object is where the user moves it.
 */
export function editMotionEnd(handle: MotionHandle | null) {
  const found = handle && findClip(sequence(), handle.clipId);
  if (!handle || !found) {
    useSequenceView.getState().update({ handle: null });
    return;
  }
  selectClips([handle.clipId]);
  goToFrame(handle.end === "from" ? found.clip.start : clipEnd(found.clip));
  if (found.track.locked) notify(lockedText(found.track));
  else useSequenceView.getState().update({ handle });
}

/** Turns the end rotation of a movement along its path. */
export function facePathAtEnd(id: string) {
  const found = findClip(sequence(), id);
  if (found?.clip.kind !== "motion") return;
  const { from, to } = found.clip;
  const object = useScene.getState().objects[found.track.objectId ?? ""];
  const rotation = pathRotation(
    from.position,
    to.position,
    Boolean(object?.camera || object?.light),
  );
  if (!rotation) return;
  const pose = poseFrom({ position: new Vector3(...to.position), quaternion: rotation });
  patchClip(id, { to: pose }, "Turn end");
}

/* Editing the selection */

/** Tells the user when locked tracks stay as they are. */
function editableOrNotify(): FoundClip[] {
  const all = selectedClips();
  const editable = all.filter(({ track }) => !track.locked);
  if (editable.length < all.length) {
    const locked = all.find(({ track }) => track.locked);
    if (locked) notify(lockedText(locked.track));
  }
  return editable;
}

const idsOf = (clips: FoundClip[]) => clips.map(({ clip }) => clip.id);
const describeClips = (clips: FoundClip[]) =>
  clips.length === 1 ? clips[0].clip.name : `${clips.length} clips`;

/** Deletes the selected clips, marker, track, or shot. */
export function deleteTimelineSelection() {
  const { markerId, trackId, shotId } = useSequenceView.getState();
  if (markerId) return deleteMarker(markerId);
  if (trackId) return deleteTrack(trackId);
  if (shotId) return deleteShot(shotId);
  const clips = editableOrNotify();
  if (clips.length === 0) return;
  editSequence(
    `Delete ${describeClips(clips)}`,
    removeClips(sequence(), idsOf(clips)),
  );
  clearTimelineSelection();
}

type ClipboardItem = {
  clip: Clip;
  trackId: string;
  objectId: ObjectId | null;
  /** Frames after the first copied clip. */
  offset: number;
};
let clipboard: { items: ClipboardItem[]; fps: number } | null = null;

export const hasClipboard = () => clipboard !== null;
export function clearClipboard() {
  clipboard = null;
}

export function copyClips() {
  const clips = selectedClips();
  if (clips.length === 0) return;
  const first = Math.min(...clips.map(({ clip }) => clip.start));
  clipboard = {
    fps: sequence().fps,
    items: clips.map(({ clip, track }) => ({
      clip: structuredClone(clip),
      trackId: track.id,
      objectId: track.objectId,
      offset: clip.start - first,
    })),
  };
  notify(`Copied ${describeClips(clips)}`);
}

export function cutClips() {
  copyClips();
  deleteTimelineSelection();
}

/**
 * Pastes at the playhead and keeps the distances between the clips. They go
 * back to their own tracks. When one selected track fits all of them, they go
 * there instead, for example to another character.
 */
export function pasteClips() {
  if (!clipboard) return;
  const current = sequence();
  if (clipboard.fps !== current.fps) {
    notify("The frame rate changed. Copy the clips again.");
    return;
  }
  const start = playheadFrame();
  const { trackId } = useSequenceView.getState();
  const chosen = current.tracks.find((track) => track.id === trackId);
  const kinds = new Set(clipboard.items.map(({ clip }) => clip.kind));
  const sources = new Set(clipboard.items.map((item) => item.trackId));
  const goesToChosen =
    chosen && sources.size === 1 && kinds.size === 1 && kinds.has(chosen.kind);

  const added: { trackId: string; clip: Clip }[] = [];
  const problems = new Set<string>();
  for (const { clip, trackId: ownId, offset } of clipboard.items) {
    const track = goesToChosen
      ? chosen
      : current.tracks.find((item) => item.id === ownId);
    const problem = !track
      ? "The track of a copied clip is gone. Select another track of the same kind first."
      : track.locked
        ? lockedText(track)
        : clipRefusal(track, clip);
    if (problem || !track) {
      problems.add(problem ?? "");
      continue;
    }
    added.push({
      trackId: track.id,
      clip: { ...copyClip(clip), start: start + offset },
    });
  }
  const [problem] = problems;
  if (problem) notify(problem);
  if (added.length === 0) return;
  editSequence(
    `Paste ${added.length === 1 ? added[0].clip.name : `${added.length} clips`}`,
    insertClips(current, added),
  );
  selectClips(added.map(({ clip }) => clip.id));
}

/** The reason why a track cannot take a clip, or null. */
export function clipRefusal(track: Track, clip: Clip): string | null {
  if (track.kind !== clip.kind) {
    return `${track.name} only takes ${trackNames[track.kind].toLowerCase()} clips.`;
  }
  if (clip.kind === "animation" && track.objectId) {
    const source = findAsset(clip.source.assetId);
    if (source && !canAnimate(track.objectId, clip.source.assetId)) {
      return `The bones of ${source.name} do not fit ${objectName(track.objectId)}.`;
    }
  }
  return null;
}

/** Puts copies right after the selection. */
export function duplicateClips() {
  const clips = editableOrNotify();
  if (clips.length === 0) return;
  const start = Math.min(...clips.map(({ clip }) => clip.start));
  const end = Math.max(...clips.map(({ clip }) => clipEnd(clip)));
  const added = clips.map(({ clip, track }) => ({
    trackId: track.id,
    clip: { ...copyClip(clip), start: clip.start + end - start },
  }));
  editSequence(
    `Duplicate ${describeClips(clips)}`,
    insertClips(sequence(), added),
  );
  selectClips(added.map(({ clip }) => clip.id));
}

/** The selected clips under the playhead, or all of them without a selection. */
/** Commands ask for this all the time, so it must not notify. */
function clipsAtPlayhead(): FoundClip[] {
  const frame = playheadFrame();
  const isInside = ({ clip }: FoundClip) =>
    clip.start < frame && frame < clipEnd(clip);
  const chosen = selectedClips();
  if (chosen.length > 0) return editableClips().filter(isInside);
  return sequence()
    .tracks.filter(({ locked, kind }) => !locked && kind !== "event")
    .flatMap((track) => track.clips.map((clip) => ({ track, clip })))
    .filter(isInside);
}

function notifyNoClip() {
  const locked = selectedClips().find(({ track }) => track.locked);
  notify(
    locked
      ? lockedText(locked.track)
      : "Move the playhead inside of a clip first.",
  );
}

export function canSplit() {
  return clipsAtPlayhead().length > 0;
}

export function splitAtPlayhead() {
  const clips = clipsAtPlayhead();
  if (clips.length === 0) return notifyNoClip();
  const { sequence: next, newIds } = splitClips(
    sequence(),
    idsOf(clips),
    playheadFrame(),
  );
  editSequence(`Split ${describeClips(clips)}`, next);
  selectClips(newIds);
}

/** Cuts off the part before or after the playhead. */
export function trimToPlayhead(edge: "start" | "end") {
  const clips = clipsAtPlayhead();
  if (clips.length === 0) return notifyNoClip();
  const { fps } = sequence();
  editSequence(
    `Trim ${edge} of ${describeClips(clips)}`,
    changeClips(sequence(), idsOf(clips), (clip) =>
      trimClip(clip, edge, playheadFrame(), fps),
    ),
  );
}

/** Mixes the selected animations with the clips before them. */
export function crossfade(seconds = 0.4) {
  const clips = editableClips().filter(({ clip }) => clip.kind === "animation");
  if (clips.length === 0) return;
  const frames = toFrame(seconds, sequence().fps);
  editSequence(
    `Blend ${describeClips(clips)}`,
    changeClips(sequence(), idsOf(clips), (clip) =>
      clip.kind === "animation"
        ? { ...clip, blendIn: Math.min(frames, clip.length) }
        : clip,
    ),
  );
}

/** Moves the selected clips by whole frames. */
export function nudgeClips(frames: number) {
  const clips = editableClips();
  if (clips.length === 0) return;
  const first = Math.min(...clips.map(({ clip }) => clip.start));
  const change = Math.max(-first, frames);
  editSequence(
    `Move ${describeClips(clips)}`,
    changeClips(sequence(), idsOf(clips), (clip) => ({
      ...clip,
      start: clip.start + change,
    })),
    { mergeKey: `nudge.${idsOf(clips).join()}` },
  );
}

export function toggleClipsEnabled() {
  const clips = editableOrNotify();
  if (clips.length === 0) return;
  const enabled = !clips.at(-1)?.clip.enabled;
  editSequence(
    `Turn ${enabled ? "on" : "off"} ${describeClips(clips)}`,
    changeClips(sequence(), idsOf(clips), (clip) => ({ ...clip, enabled })),
  );
}

/* Markers */

export function addMarker(
  frame = playheadFrame(),
  category: MarkerCategory = "custom",
) {
  const marker = createMarker(frame, category);
  const current = sequence();
  editSequence(
    `Add marker ${marker.name}`,
    withMarkers(current, [...current.markers, marker]),
  );
  selectMarker(marker.id);
  return marker.id;
}

export function changeMarker(
  id: string,
  patch: Partial<Marker>,
  label: string,
  mergeKey?: string,
) {
  const marker = sequence().markers.find((item) => item.id === id);
  if (!marker) return;
  editSequence(`${label} marker ${marker.name}`, patchMarker(sequence(), id, patch), {
    mergeKey: mergeKey && `marker.${id}.${mergeKey}`,
  });
}

export function duplicateMarker(id: string) {
  const current = sequence();
  const marker = current.markers.find((item) => item.id === id);
  if (!marker) return;
  const { id: newId } = createMarker(0);
  const frame = marker.frame + current.fps;
  editSequence(
    `Duplicate marker ${marker.name}`,
    withMarkers(current, [...current.markers, { ...marker, id: newId, frame }]),
  );
  selectMarker(newId);
}

export function deleteMarker(id: string) {
  const current = sequence();
  const marker = current.markers.find((item) => item.id === id);
  if (!marker) return;
  editSequence(
    `Delete marker ${marker.name}`,
    withMarkers(
      current,
      current.markers.filter((item) => item !== marker),
    ),
  );
  clearTimelineSelection();
}

/* Time settings */

export function setFrameRate(fps: FrameRate) {
  const current = sequence();
  if (fps === current.fps) return;
  const { time, playing, update } = usePlayback.getState();
  editSequence(`Use ${fps} frames per second`, changeFrameRate(current, fps));
  if (!playing) update({ time: toSeconds(toFrame(time, fps), fps) });
}

/** Sets the length in frames. Null follows the shots. */
export async function setDuration(duration: number | null) {
  const scene = useScene.getState();
  const current = scene.sequence;
  const next =
    duration === null
      ? null
      : Math.min(MAX_SECONDS * current.fps, Math.max(1, Math.round(duration)));
  if (next === current.duration) return;
  const before = filmFrames(scene);
  const after = filmFrames({ ...scene, sequence: { ...current, duration: next } });

  // Only ask about clips that the new end cuts off.
  const lost = current.tracks
    .flatMap(({ clips }) => clips)
    .filter((clip) => clipEnd(clip) > after).length;
  const shots = cutFrames(scene).slice(0, -1).filter((cut) => cut >= after).length;
  if (after < before && (lost > 0 || shots > 0)) {
    const parts = [
      ...(lost > 0 ? [`${lost === 1 ? "One clip goes" : `${lost} clips go`} on`] : []),
      ...(shots > 0 ? [`${shots === 1 ? "one shot starts" : `${shots} shots start`}`] : []),
    ].join(" and ");
    const answer = await useUi.getState().ask({
      title: `Shorten the film to ${formatLength(after, current.fps)}?`,
      text: `${parts} after the new end. They stay in the timeline, but they do not play. You can undo this.`,
      actions: [{ id: "shorten", label: "Shorten", isPrimary: true }],
    });
    if (!answer) return;
    if (useScene.getState() !== scene) {
      notify("The scene changed. The length stays the same.");
      return;
    }
  }
  editSequence(
    next === null
      ? "Use the length of the shots"
      : `Set length to ${formatLength(next, current.fps)}`,
    { ...current, duration: next },
  );
}

/** The last frame that something needs. */
export function fitDurationToClips() {
  const end = contentEnd(sequence());
  if (end > 0) void setDuration(end);
}

export function setRange(range: FrameRange | null, mergeKey?: string) {
  const start = range && Math.max(0, Math.round(range.start));
  editSequence(
    range ? "Set playback range" : "Clear playback range",
    {
      ...sequence(),
      range:
        range && start !== null
          ? { start, end: Math.max(start + 1, Math.round(range.end)) }
          : null,
    },
    { mergeKey },
  );
}

/** Moves the start or the end of the range to the playhead. */
export function setRangeEdge(edge: "start" | "end") {
  const scene = useScene.getState();
  const frame = playheadFrame();
  const end = filmFrames(scene);
  const range = scene.sequence.range ?? { start: 0, end };
  if (edge === "start") {
    setRange({ start: frame, end: range.end > frame ? range.end : end });
  } else setRange({ start: range.start < frame ? range.start : 0, end: frame });
}

export function setRangeToSelection() {
  const clips = selectedClips();
  if (clips.length === 0) return;
  setRange({
    start: Math.min(...clips.map(({ clip }) => clip.start)),
    end: Math.max(...clips.map(({ clip }) => clipEnd(clip))),
  });
}

/* Moving the playhead */

export function goToFrame(frame: number) {
  const scene = useScene.getState();
  const last = filmFrames(scene);
  const time = toSeconds(
    Math.min(last, Math.max(0, Math.round(frame))),
    scene.sequence.fps,
  );
  usePlayback
    .getState()
    .update({ time: Math.min(currentDuration(), time), playing: false });
}

export function stepFrame(direction: 1 | -1) {
  goToFrame(playheadFrame() + direction);
}

function goToNext(frames: number[], direction: 1 | -1) {
  const frame = playheadFrame();
  const sorted = [...new Set(frames)].sort((a, b) => a - b);
  const next =
    direction > 0
      ? sorted.find((item) => item > frame)
      : sorted.findLast((item) => item < frame);
  if (next !== undefined) goToFrame(next);
}

export function goToMarker(direction: 1 | -1) {
  goToNext(
    sequence().markers.map(({ frame }) => frame),
    direction,
  );
}

/** Goes to the next edge of a selected track, or of any clip or cut. */
export function goToClipEdge(direction: 1 | -1) {
  const { tracks } = sequence();
  const { trackId, clipIds } = useSequenceView.getState();
  const chosen = tracks.filter(
    ({ id, clips }) => id === trackId || clips.some((clip) => clipIds.includes(clip.id)),
  );
  const edges = (chosen.length > 0 ? chosen : tracks).flatMap(({ clips }) =>
    clips.flatMap((clip) => [clip.start, clipEnd(clip)]),
  );
  goToNext(
    chosen.length > 0 ? edges : [...edges, ...cutFrames(useScene.getState())],
    direction,
  );
}

/** Plays only a part, for example one clip. */
export function playPart(start: number, end: number) {
  const { fps } = sequence();
  usePlayback.getState().update({
    time: toSeconds(start, fps),
    playing: true,
    stopAt: Math.min(currentDuration(), toSeconds(end, fps)),
  });
}

/** True while the timeline decides where an object is. */
export function isMovedByTimeline(id: ObjectId) {
  const scene = useScene.getState();
  return objectMotion(scene, id, now()) !== null;
}

/** Objects that a new track of this kind can use. */
export function objectsForTrack(kind: TrackKind): SceneObject[] {
  return Object.values(useScene.getState().objects).filter(
    (object) =>
      canHaveTrack(object, kind) &&
      (kind !== "animation" || (modelOf(object.id)?.model.clips.length ?? 0) > 0),
  );
}
