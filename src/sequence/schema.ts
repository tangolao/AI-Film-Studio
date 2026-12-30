import { easings } from "../cinema/types";
import type { ObjectId } from "../scene/types";
import {
  anyText,
  choice,
  color,
  fail,
  flag,
  id,
  list,
  metadata,
  number,
  record,
  SchemaError,
  text,
  vector,
} from "../project/checks";
import { MAX_SECONDS } from "./time";
import {
  environmentProperties,
  facings,
  frameRates,
  lightProperties,
  markerCategories,
  trackKinds,
  type Clip,
  type FrameRate,
  type LightChange,
  type Marker,
  type MotionPose,
  type SequenceData,
  type Track,
  type TrackKind,
} from "./types";
import { sequenceLimits as limits } from "./values";

/*
 * Checks the timeline of an unknown file. One wrong clip must not lock the user
 * out of a film, so it is left out with a warning. The session then keeps the
 * stored data as it was, so nothing is lost without a trace.
 */

const MAX_FRAMES = MAX_SECONDS * 60;

function frame(value: unknown, path: string, min = 0) {
  return Number.isInteger(number(value, path, min, MAX_FRAMES))
    ? (value as number)
    : fail(path, "must be a whole number");
}

function frameRate(value: unknown, path: string): FrameRate {
  return (
    frameRates.find((rate) => rate === value) ??
    fail(path, `must be one of: ${frameRates.join(", ")}`)
  );
}

function pose(value: unknown, path: string): MotionPose {
  const data = record(value, path);
  const position = vector(data.position, `${path}.position`);
  for (const part of position) {
    number(part, `${path}.position`, ...limits.position);
  }
  return { position, rotation: vector(data.rotation, `${path}.rotation`) };
}

function lightChange(
  data: Record<string, unknown>,
  path: string,
): LightChange {
  const property = choice(data.property, lightProperties, `${path}.property`);
  if (property === "enabled") {
    return { property, value: flag(data.value, `${path}.value`) };
  }
  const easing = choice(data.easing, easings, `${path}.easing`);
  if (property === "color") {
    return {
      property,
      from: color(data.from, `${path}.from`),
      to: color(data.to, `${path}.to`),
      easing,
    };
  }
  return {
    property,
    from: number(data.from, `${path}.from`, ...limits.intensity),
    to: number(data.to, `${path}.to`, ...limits.intensity),
    easing,
  };
}

function parseClip(value: unknown, path: string, kind: TrackKind): Clip {
  const data = record(value, path);
  if (data.kind !== kind) fail(`${path}.kind`, `must be ${kind}`);
  const base = {
    id: id(data.id, `${path}.id`),
    name: text(data.name, `${path}.name`),
    start: frame(data.start, `${path}.start`),
    length: frame(data.length, `${path}.length`, 1),
    enabled: flag(data.enabled, `${path}.enabled`),
    metadata: metadata(data.metadata, `${path}.metadata`),
  };
  switch (kind) {
    case "animation": {
      const source = record(data.source, `${path}.source`);
      return {
        ...base,
        kind,
        source: {
          assetId: id(source.assetId, `${path}.source.assetId`),
          clip: anyText(source.clip, `${path}.source.clip`),
        },
        speed: number(data.speed, `${path}.speed`, ...limits.speed),
        offset: number(data.offset, `${path}.offset`, ...limits.offset),
        loop: flag(data.loop, `${path}.loop`),
        reverse: flag(data.reverse, `${path}.reverse`),
        blendIn: frame(data.blendIn, `${path}.blendIn`),
        blendOut: frame(data.blendOut, `${path}.blendOut`),
      };
    }
    case "motion":
      return {
        ...base,
        kind,
        from: pose(data.from, `${path}.from`),
        to: pose(data.to, `${path}.to`),
        easing: choice(data.easing, easings, `${path}.easing`),
        facing: choice(data.facing, facings, `${path}.facing`),
        turnIn: frame(data.turnIn, `${path}.turnIn`),
        turnOut: frame(data.turnOut, `${path}.turnOut`),
      };
    case "visibility":
      return { ...base, kind, visible: flag(data.visible, `${path}.visible`) };
    case "light":
      return { ...base, kind, ...lightChange(data, path) };
    case "environment": {
      const property = choice(
        data.property,
        environmentProperties,
        `${path}.property`,
      );
      return {
        ...base,
        kind,
        property,
        from: number(data.from, `${path}.from`, ...limits[property]),
        to: number(data.to, `${path}.to`, ...limits[property]),
        easing: choice(data.easing, easings, `${path}.easing`),
      };
    }
    case "event":
      return {
        ...base,
        kind,
        category: choice(data.category, markerCategories, `${path}.category`),
        notes: anyText(data.notes, `${path}.notes`),
      };
  }
}

function parseMarker(value: unknown, path: string): Marker {
  const data = record(value, path);
  return {
    id: id(data.id, `${path}.id`),
    name: text(data.name, `${path}.name`),
    frame: frame(data.frame, `${path}.frame`),
    color: color(data.color, `${path}.color`),
    category: choice(data.category, markerCategories, `${path}.category`),
    notes: anyText(data.notes, `${path}.notes`),
  };
}

/** Reads a list and leaves out the items that are wrong or not unique. */
function readItems<T extends { id: string }>(
  value: unknown,
  path: string,
  max: number,
  read: (item: unknown, path: string) => T,
  warnings: string[],
  seen = new Set<string>(),
): T[] {
  const result: T[] = [];
  list(
    value,
    path,
    (item, itemPath) => {
      try {
        const parsed = read(item, itemPath);
        if (seen.has(parsed.id)) fail(`${itemPath}.id`, "is not unique");
        seen.add(parsed.id);
        result.push(parsed);
      } catch (error) {
        if (!(error instanceof SchemaError)) throw error;
        warnings.push(error.message);
      }
    },
    max,
  );
  return result;
}

export function parseSequence(
  value: unknown,
  path: string,
  warnings: string[],
): SequenceData {
  const data = record(value, path);
  const range = data.range === null ? null : record(data.range, `${path}.range`);
  const start = range && frame(range.start, `${path}.range.start`);
  const groups = readItems(
    data.groups,
    `${path}.groups`,
    limits.tracks,
    (item, itemPath) => {
      const group = record(item, itemPath);
      return {
        id: id(group.id, `${itemPath}.id`),
        name: text(group.name, `${itemPath}.name`),
      };
    },
    warnings,
  );
  const clipIds = new Set<string>();

  return {
    fps: frameRate(data.fps, `${path}.fps`),
    duration:
      data.duration === null
        ? null
        : frame(data.duration, `${path}.duration`, 1),
    range:
      range && start !== null
        ? { start, end: frame(range.end, `${path}.range.end`, start + 1) }
        : null,
    groups,
    tracks: readItems(
      data.tracks,
      `${path}.tracks`,
      limits.tracks,
      (item, itemPath): Track => {
        const track = record(item, itemPath);
        const kind = choice(track.kind, trackKinds, `${itemPath}.kind`);
        const { objectId, groupId } = track;
        return {
          id: id(track.id, `${itemPath}.id`),
          name: text(track.name, `${itemPath}.name`),
          kind,
          objectId: objectId === null ? null : id(objectId, `${itemPath}.objectId`),
          muted: flag(track.muted, `${itemPath}.muted`),
          solo: flag(track.solo, `${itemPath}.solo`),
          locked: flag(track.locked, `${itemPath}.locked`),
          groupId: groups.some((group) => group.id === groupId)
            ? (groupId as string)
            : null,
          clips: readItems(
            track.clips,
            `${itemPath}.clips`,
            limits.clips,
            (clip, clipPath) => parseClip(clip, clipPath, kind),
            warnings,
            clipIds,
          ),
          metadata: metadata(track.metadata, `${itemPath}.metadata`),
        };
      },
      warnings,
    ),
    markers: readItems(
      data.markers,
      `${path}.markers`,
      limits.markers,
      parseMarker,
      warnings,
    ),
  };
}

/**
 * Tracks of objects that do not exist stay, but without an object. The user can
 * give them another one.
 */
export function checkTrackObjects(
  sequence: SequenceData,
  hasObject: (id: ObjectId) => boolean,
  warnings: string[],
) {
  for (const track of sequence.tracks) {
    if (!track.objectId || hasObject(track.objectId)) continue;
    warnings.push(`The object of the track ${track.name} is missing.`);
    track.objectId = null;
  }
}
