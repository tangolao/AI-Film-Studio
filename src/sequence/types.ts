import type { Easing } from "../cinema/types";
import type { JsonValue, ObjectId, Vector } from "../scene/types";

/*
 * The timeline as plain JSON data. It belongs to the scene, so it is saved and
 * undone together with the objects that it moves. Playback, zoom, and the
 * selection are in the stores and never in here.
 *
 * All positions are whole frames. Only two things are not: the shots, which
 * keep their own seconds in `scene.film`, and `offset`, which is a time inside
 * an animation file and does not depend on the frame rate of the film.
 *
 * A new kind of track, such as audio, face, or lip sync, needs an entry in
 * `trackKinds`, a clip type, a reader in schema.ts, and a channel in
 * evaluate.ts. Projects from a newer studio are refused, so an unknown track
 * is never lost.
 */

export const frameRates = [24, 25, 30, 48, 50, 60] as const;
export type FrameRate = (typeof frameRates)[number];

export const trackKinds = [
  "animation",
  "motion",
  "visibility",
  "light",
  "environment",
  "event",
] as const;
export type TrackKind = (typeof trackKinds)[number];

type ClipBase = {
  id: string;
  name: string;
  /** The first frame. */
  start: number;
  /** The number of frames. The clip ends before `start + length`. */
  length: number;
  /** A clip that is off stays in the timeline but has no effect. */
  enabled: boolean;
  metadata: Record<string, JsonValue>;
};

/** An instance of a clip from a model file. The file never changes. */
export type AnimationClip = ClipBase & {
  kind: "animation";
  source: { assetId: string; clip: string };
  speed: number;
  /** Seconds inside the source where the instance starts. */
  offset: number;
  loop: boolean;
  reverse: boolean;
  /** Frames at the start and the end that mix with other clips. */
  blendIn: number;
  blendOut: number;
};

/** A place in the space of the parent, like the transform of an object. */
export type MotionPose = { position: Vector; rotation: Vector };

/**
 * "path" looks where the object goes, "turn" goes from the start rotation to
 * the end rotation, and "fixed" keeps the start rotation.
 */
export const facings = ["path", "turn", "fixed"] as const;
export type Facing = (typeof facings)[number];

export type MotionClip = ClipBase & {
  kind: "motion";
  from: MotionPose;
  to: MotionPose;
  easing: Easing;
  facing: Facing;
  /** With "path": frames to turn from the start rotation, and to the end one. */
  turnIn: number;
  turnOut: number;
};

export type VisibilityClip = ClipBase & {
  kind: "visibility";
  visible: boolean;
};

export type LightChange =
  | { property: "enabled"; value: boolean }
  | { property: "intensity"; from: number; to: number; easing: Easing }
  | { property: "color"; from: string; to: string; easing: Easing };
export const lightProperties = ["enabled", "intensity", "color"] as const;
export type LightProperty = LightChange["property"];
export type LightClip = ClipBase & { kind: "light" } & LightChange;

export const environmentProperties = ["exposure", "fogDensity"] as const;
export type EnvironmentProperty = (typeof environmentProperties)[number];
export type EnvironmentClip = ClipBase & {
  kind: "environment";
  property: EnvironmentProperty;
  from: number;
  to: number;
  easing: Easing;
};

export const markerCategories = [
  "sceneStart",
  "dialogue",
  "action",
  "cameraCut",
  "lighting",
  "sound",
  "sceneEnd",
  "custom",
] as const;
export type MarkerCategory = (typeof markerCategories)[number];

/** A note with a length. The studio shows it, but never runs anything. */
export type EventClip = ClipBase & {
  kind: "event";
  category: MarkerCategory;
  notes: string;
};

export type Clip =
  | AnimationClip
  | MotionClip
  | VisibilityClip
  | LightClip
  | EnvironmentClip
  | EventClip;
export type ClipOf<Kind extends TrackKind> = Extract<Clip, { kind: Kind }>;

export type Track = {
  id: string;
  name: string;
  kind: TrackKind;
  /** The object that the clips change. Some kinds have none. */
  objectId: ObjectId | null;
  muted: boolean;
  /** While any track is solo, only solo tracks have an effect. */
  solo: boolean;
  locked: boolean;
  groupId: string | null;
  /** Every clip has the kind of its track. */
  clips: Clip[];
  metadata: Record<string, JsonValue>;
};

export type TrackGroup = { id: string; name: string };

export type Marker = {
  id: string;
  name: string;
  frame: number;
  color: string;
  category: MarkerCategory;
  notes: string;
};

/** The first frame, and the frame after the last one. */
export type FrameRange = { start: number; end: number };

export type SequenceData = {
  fps: FrameRate;
  /** The length in frames. Null is as long as all shots together. */
  duration: number | null;
  /** The part that plays, and that repeats while loop is on. */
  range: FrameRange | null;
  /** From top to bottom. An upper track wins over a lower one. */
  tracks: Track[];
  groups: TrackGroup[];
  markers: Marker[];
};
