import {
  choice,
  color,
  fail,
  flag,
  id,
  list,
  number,
  record,
  text,
  vector,
} from "../project/checks";
import { MIN_SCALE } from "../scene/matrices";
import type { Transform } from "../scene/types";
import {
  backgroundModes,
  fogModes,
  lightTypes,
  reflectionSources,
  shadowResolutions,
  type LightingSetup,
  type LightSettings,
  type ShadowSettings,
  type WorldSettings,
} from "./types";
import { lightLimits, shadowLimits } from "./values";

type Limits = Record<string, readonly [number, number]>;

/** Reads all numbers that have limits. */
export function readNumbers<T extends Limits>(
  data: Record<string, unknown>,
  limits: T,
  path: string,
): Record<keyof T, number> {
  return Object.fromEntries(
    Object.entries(limits).map(([key, [min, max]]) => [
      key,
      number(data[key], `${path}.${key}`, min, max),
    ]),
  ) as Record<keyof T, number>;
}

function parseShadow(value: unknown, path: string): ShadowSettings {
  const data = record(value, path);
  const { resolution } = data;
  const size = shadowResolutions.find((item) => item === resolution);
  if (resolution !== "auto" && !size) {
    fail(`${path}.resolution`, `must be auto or ${shadowResolutions.join(", ")}`);
  }
  return {
    enabled: flag(data.enabled, `${path}.enabled`),
    resolution: size ?? "auto",
    ...readNumbers(data, shadowLimits, path),
  };
}

export function parseLight(value: unknown, path: string): LightSettings {
  const data = record(value, path);
  return {
    type: choice(data.type, lightTypes, `${path}.type`),
    enabled: flag(data.enabled, `${path}.enabled`),
    color: color(data.color, `${path}.color`),
    kelvin:
      data.kelvin === null
        ? null
        : number(data.kelvin, `${path}.kelvin`, 1000, 40_000),
    groundColor: color(data.groundColor, `${path}.groundColor`),
    ...readNumbers(data, lightLimits, path),
    shadow: parseShadow(data.shadow, `${path}.shadow`),
  };
}

export function parseTransform(value: unknown, path: string): Transform {
  const data = record(value, path);
  return {
    position: vector(data.position, `${path}.position`),
    rotation: vector(data.rotation, `${path}.rotation`),
    scale: vector(data.scale, `${path}.scale`, MIN_SCALE),
  };
}

export function parseWorld(value: unknown, path: string): WorldSettings {
  const data = record(value, path);
  const part = (name: string) => record(data[name], `${path}.${name}`);
  const [background, sky, ambient, sun, reflections, fog] = [
    "background",
    "sky",
    "ambient",
    "sun",
    "reflections",
    "fog",
  ].map(part);

  return {
    background: {
      mode: choice(background.mode, backgroundModes, `${path}.background.mode`),
      color: color(background.color, `${path}.background.color`),
      ...readNumbers(
        background,
        { intensity: [0, 20], blur: [0, 1] },
        `${path}.background`,
      ),
    },
    sky: {
      top: color(sky.top, `${path}.sky.top`),
      horizon: color(sky.horizon, `${path}.sky.horizon`),
      ground: color(sky.ground, `${path}.sky.ground`),
      glow: number(sky.glow, `${path}.sky.glow`, 0, 5),
    },
    ambient: {
      color: color(ambient.color, `${path}.ambient.color`),
      groundColor: color(ambient.groundColor, `${path}.ambient.groundColor`),
      intensity: number(ambient.intensity, `${path}.ambient.intensity`, 0, 100),
    },
    sun: {
      enabled: flag(sun.enabled, `${path}.sun.enabled`),
      color: color(sun.color, `${path}.sun.color`),
      ...readNumbers(
        sun,
        { intensity: [0, 100], azimuth: [-360, 360], elevation: [-90, 90] },
        `${path}.sun`,
      ),
      shadow: parseShadow(sun.shadow, `${path}.sun.shadow`),
    },
    reflections: {
      source: choice(
        reflections.source,
        reflectionSources,
        `${path}.reflections.source`,
      ),
      ...readNumbers(
        reflections,
        { intensity: [0, 20], rotation: [-360, 360] },
        `${path}.reflections`,
      ),
    },
    image: data.image === null ? null : id(data.image, `${path}.image`),
    fog: {
      mode: choice(fog.mode, fogModes, `${path}.fog.mode`),
      color: color(fog.color, `${path}.fog.color`),
      ...readNumbers(
        fog,
        { near: [0, 10_000], far: [0.01, 100_000], density: [0, 10] },
        `${path}.fog`,
      ),
    },
    hour:
      data.hour === null ? null : number(data.hour, `${path}.hour`, 0, 24),
  };
}

export function parseSetup(value: unknown, path: string): LightingSetup {
  const data = record(value, path);
  return {
    lights: list(
      data.lights,
      `${path}.lights`,
      (item, itemPath) => {
        const light = record(item, itemPath);
        return {
          name: text(light.name, `${itemPath}.name`),
          light: parseLight(light.light, `${itemPath}.light`),
          transform: parseTransform(light.transform, `${itemPath}.transform`),
        };
      },
      200,
    ),
    world: parseWorld(data.world, `${path}.world`),
    exposure: number(data.exposure, `${path}.exposure`, 0, 10),
  };
}
