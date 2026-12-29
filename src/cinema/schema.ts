import { readNumbers } from "../lighting/schema";
import {
  choice,
  fail,
  flag,
  id,
  list,
  number,
  record,
  text,
  vector,
} from "../project/checks";
import {
  easings,
  moveTypes,
  projections,
  type CameraData,
  type CameraFocus,
  type CameraTarget,
  type FilmSettings,
  type Shot,
  type Size,
} from "./types";
import {
  cameraLimits,
  depthLimits,
  moveLimits,
  ratioLimits,
  sensorLimits,
  shotLimits,
} from "./values";

function size(
  value: unknown,
  path: string,
  [min, max]: readonly [number, number],
): Size {
  const data = record(value, path);
  return {
    width: number(data.width, `${path}.width`, min, max),
    height: number(data.height, `${path}.height`, min, max),
  };
}

/** The shape of a picture, such as 16 to 9. */
export function parseRatio(value: unknown, path: string): Size {
  const ratio = size(value, path, [0.01, 100_000]);
  const [min, max] = ratioLimits;
  const shape = ratio.width / ratio.height;
  if (shape < min || shape > max) fail(path, "is too long or too high");
  return ratio;
}

function parseTarget(value: unknown, path: string): CameraTarget {
  const data = record(value, path);
  const type = choice(data.type, ["none", "point", "object"], `${path}.type`);
  if (type === "none") return { type };
  if (type === "point") {
    return { type, point: vector(data.point, `${path}.point`) };
  }
  return {
    type: "object",
    objectId: id(data.objectId, `${path}.objectId`),
    offset: vector(data.offset, `${path}.offset`),
  };
}

function parseFocus(value: unknown, path: string): CameraFocus {
  const data = record(value, path);
  const mode = choice(
    data.mode,
    ["manual", "target", "object"],
    `${path}.mode`,
  );
  if (mode !== "object") return { mode };
  return {
    mode,
    objectId: id(data.objectId, `${path}.objectId`),
    offset: vector(data.offset, `${path}.offset`),
  };
}

export function parseCamera(value: unknown, path: string): CameraData {
  const data = record(value, path);
  const depth = record(data.depthOfField, `${path}.depthOfField`);
  const move = record(data.move, `${path}.move`);
  const camera: CameraData = {
    projection: choice(data.projection, projections, `${path}.projection`),
    ...readNumbers(data, cameraLimits, path),
    sensor: size(data.sensor, `${path}.sensor`, sensorLimits),
    aspect: parseRatio(data.aspect, `${path}.aspect`),
    target: parseTarget(data.target, `${path}.target`),
    follow: flag(data.follow, `${path}.follow`),
    focus: parseFocus(data.focus, `${path}.focus`),
    depthOfField: {
      enabled: flag(depth.enabled, `${path}.depthOfField.enabled`),
      ...readNumbers(depth, depthLimits, `${path}.depthOfField`),
    },
    move: {
      type: choice(move.type, moveTypes, `${path}.move.type`),
      easing: choice(move.easing, easings, `${path}.move.easing`),
      ...readNumbers(move, moveLimits, `${path}.move`),
    },
  };
  if (camera.far <= camera.near) {
    fail(`${path}.far`, "must be larger than the near distance");
  }
  return camera;
}

function parseShot(value: unknown, path: string): Shot {
  const data = record(value, path);
  const viewpoint = record(data.viewpoint, `${path}.viewpoint`);
  const transition = record(data.transition, `${path}.transition`);
  return {
    id: id(data.id, `${path}.id`),
    name: text(data.name, `${path}.name`),
    duration: number(data.duration, `${path}.duration`, ...shotLimits.duration),
    cameraId:
      data.cameraId === null ? null : id(data.cameraId, `${path}.cameraId`),
    viewpoint: {
      position: vector(viewpoint.position, `${path}.viewpoint.position`),
      target: vector(viewpoint.target, `${path}.viewpoint.target`),
    },
    transition: {
      type: choice(
        transition.type,
        ["cut", "smooth"],
        `${path}.transition.type`,
      ),
      duration: number(
        transition.duration,
        `${path}.transition.duration`,
        ...shotLimits.transition,
      ),
    },
  };
}

export function parseFilm(value: unknown, path: string): FilmSettings {
  const data = record(value, path);
  const shots = list(data.shots, `${path}.shots`, parseShot, 5000);
  if (shots.length === 0) fail(`${path}.shots`, "must have at least one shot");
  if (new Set(shots.map((item) => item.id)).size !== shots.length) {
    fail(`${path}.shots`, "has two shots with the same ID");
  }
  return {
    shots,
    activeCameraId:
      data.activeCameraId === null
        ? null
        : id(data.activeCameraId, `${path}.activeCameraId`),
  };
}
