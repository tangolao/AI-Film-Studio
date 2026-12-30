import type { Easing } from "../cinema/types";
import { createId } from "../scene/id";
import type { ObjectId } from "../scene/types";
import type {
  AnimationClip,
  Clip,
  EnvironmentClip,
  EnvironmentProperty,
  EventClip,
  LightChange,
  LightClip,
  Marker,
  MarkerCategory,
  MotionClip,
  MotionPose,
  SequenceData,
  Track,
  TrackKind,
  VisibilityClip,
} from "./types";

/* Start values, limits, and names of the timeline. */

export const emptySequence: SequenceData = {
  // Tenths of a second, which older films use for their shots, are whole
  // frames at this rate.
  fps: 30,
  duration: null,
  range: null,
  tracks: [],
  groups: [],
  markers: [],
};

export const sequenceLimits = {
  speed: [0.05, 20],
  /** In seconds. Below zero, a clip waits in its first pose. */
  offset: [-3600, 3600],
  position: [-100_000, 100_000],
  intensity: [0, 100_000],
  exposure: [0, 20],
  fogDensity: [0, 5],
  tracks: 500,
  clips: 20_000,
  markers: 5000,
} as const;

export const trackNames: Record<TrackKind, string> = {
  animation: "Animation",
  motion: "Motion",
  visibility: "Visibility",
  light: "Light",
  environment: "Environment",
  event: "Events",
};

/** "Mia animation", but "Lamp light" and not "Lamp light light". */
export function trackTitle(kind: TrackKind, owner: string) {
  const suffix = trackNames[kind].toLowerCase();
  if (!owner) return trackNames[kind];
  return owner.toLowerCase().endsWith(suffix) ? owner : `${owner} ${suffix}`;
}

export const categoryNames: Record<MarkerCategory, string> = {
  sceneStart: "Scene start",
  dialogue: "Dialogue",
  action: "Character action",
  cameraCut: "Camera cut",
  lighting: "Lighting change",
  sound: "Sound cue",
  sceneEnd: "Scene end",
  custom: "Custom",
};

/** Colors that are clear on the light and on the dark theme. */
export const categoryColors: Record<MarkerCategory, string> = {
  sceneStart: "#3f9d5f",
  dialogue: "#3d85c9",
  action: "#c77a1f",
  cameraCut: "#8a63c9",
  lighting: "#b89a1c",
  sound: "#2b9a9a",
  sceneEnd: "#c9503f",
  custom: "#82868d",
};

export function createTrack(
  kind: TrackKind,
  name: string,
  objectId: ObjectId | null = null,
  clips: Clip[] = [],
): Track {
  return {
    id: createId(),
    name,
    kind,
    objectId,
    muted: false,
    solo: false,
    locked: false,
    groupId: null,
    clips,
    metadata: {},
  };
}

type Place = { start: number; length: number; name?: string };

function base({ start, length, name }: Place, fallback: string) {
  return {
    id: createId(),
    name: name ?? fallback,
    start: Math.max(0, Math.round(start)),
    length: Math.max(1, Math.round(length)),
    enabled: true,
    metadata: {},
  };
}

export function createAnimationClip(
  place: Place,
  source: AnimationClip["source"],
  values: Partial<
    Pick<
      AnimationClip,
      "speed" | "offset" | "loop" | "reverse" | "blendIn" | "blendOut"
    >
  > = {},
): AnimationClip {
  return {
    ...base(place, source.clip || "Clip"),
    kind: "animation",
    source,
    speed: 1,
    offset: 0,
    loop: true,
    reverse: false,
    blendIn: 0,
    blendOut: 0,
    ...values,
  };
}

export function createMotionClip(
  place: Place,
  from: MotionPose,
  to: MotionPose,
  values: Partial<
    Pick<MotionClip, "easing" | "facing" | "turnIn" | "turnOut">
  > = {},
): MotionClip {
  return {
    ...base(place, "Move"),
    kind: "motion",
    from,
    to,
    easing: "inOut",
    facing: "path",
    turnIn: 0,
    turnOut: 0,
    ...values,
  };
}

export function createVisibilityClip(
  place: Place,
  visible: boolean,
): VisibilityClip {
  return {
    ...base(place, visible ? "Visible" : "Hidden"),
    kind: "visibility",
    visible,
  };
}

const lightClipNames = {
  enabled: "On or off",
  intensity: "Intensity",
  color: "Color",
};

export function createLightClip(place: Place, change: LightChange): LightClip {
  const name =
    change.property === "enabled"
      ? change.value
        ? "On"
        : "Off"
      : lightClipNames[change.property];
  return { ...base(place, name), kind: "light", ...change };
}

export const environmentNames: Record<EnvironmentProperty, string> = {
  exposure: "Exposure",
  fogDensity: "Fog density",
};

export function createEnvironmentClip(
  place: Place,
  property: EnvironmentProperty,
  from: number,
  to: number,
  easing: Easing = "inOut",
): EnvironmentClip {
  return {
    ...base(place, environmentNames[property]),
    kind: "environment",
    property,
    from,
    to,
    easing,
  };
}

export function createEventClip(
  place: Place,
  category: MarkerCategory,
  notes = "",
): EventClip {
  return {
    ...base(place, categoryNames[category]),
    kind: "event",
    category,
    notes,
  };
}

export function createMarker(
  frame: number,
  category: MarkerCategory = "custom",
  name = category === "custom" ? "Marker" : categoryNames[category],
  notes = "",
): Marker {
  return {
    id: createId(),
    name,
    frame: Math.max(0, Math.round(frame)),
    color: categoryColors[category],
    category,
    notes,
  };
}
