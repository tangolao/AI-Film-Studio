import type { Transform } from "../scene/types";

/*
 * Lights and the world around a scene as plain JSON data. Three.js lights are
 * made from this data in runtime.ts and world.ts and are never saved.
 */

export const lightTypes = [
  "directional",
  "point",
  "spot",
  "area",
  "hemisphere",
  "ambient",
] as const;
export type LightType = (typeof lightTypes)[number];

export const shadowQualities = ["low", "medium", "high", "ultra"] as const;
export type ShadowQuality = (typeof shadowQualities)[number];

export const shadowResolutions = [512, 1024, 2048, 4096] as const;
export type ShadowResolution = "auto" | (typeof shadowResolutions)[number];

export type ShadowSettings = {
  enabled: boolean;
  /** "auto" uses the shadow quality of the project. */
  resolution: ShadowResolution;
  /** Moves the shadow away from the surface, against dark stripes. */
  bias: number;
  normalBias: number;
  /** How soft the edge is. */
  radius: number;
  /** One is a full shadow, and zero is none. */
  strength: number;
  /** How far the shadow of a directional light reaches, from its center. */
  size: number;
  near: number;
  far: number;
};

/**
 * All settings of a light. Each type only uses some of them, so a light keeps
 * its values when the user tries another type. A light shines along its own
 * negative Z axis, so its direction is the rotation of the scene object.
 */
export type LightSettings = {
  type: LightType;
  enabled: boolean;
  color: string;
  /** Set while the color comes from a temperature. */
  kelvin: number | null;
  /** The light from below, for hemisphere lights. */
  groundColor: string;
  intensity: number;
  /** Where the light ends. Zero means that it never ends. */
  distance: number;
  decay: number;
  /** Half of the cone, in radians. */
  angle: number;
  penumbra: number;
  width: number;
  height: number;
  /** How far the target is away. It only matters for the target fields. */
  aimDistance: number;
  shadow: ShadowSettings;
};
export type LightKey = Exclude<keyof LightSettings, "type" | "shadow">;

export const backgroundModes = ["color", "sky", "image", "none"] as const;
export const reflectionSources = [
  "none",
  "sky",
  "studio",
  "room",
  "neutral",
  "image",
] as const;
export const fogModes = ["none", "linear", "exponential"] as const;

export type SunSettings = {
  enabled: boolean;
  color: string;
  intensity: number;
  /** In degrees around the scene. Zero is the front. */
  azimuth: number;
  /** In degrees above the horizon. */
  elevation: number;
  shadow: ShadowSettings;
};

/** The light and atmosphere around a scene. */
export type WorldSettings = {
  background: {
    mode: (typeof backgroundModes)[number];
    color: string;
    /** For the sky and for images. */
    intensity: number;
    blur: number;
  };
  sky: {
    top: string;
    horizon: string;
    ground: string;
    /** How much the sky shines around the sun. */
    glow: number;
  };
  ambient: { color: string; groundColor: string; intensity: number };
  sun: SunSettings;
  reflections: {
    source: (typeof reflectionSources)[number];
    intensity: number;
    /** In degrees. */
    rotation: number;
  };
  /** An HDR image from the library for the background and the reflections. */
  image: string | null;
  fog: {
    mode: (typeof fogModes)[number];
    color: string;
    near: number;
    far: number;
    density: number;
  };
  /** The time of day in hours, or null when the user chose other values. */
  hour: number | null;
};
/** The parts of the world that hold several values. */
export type WorldPart = Exclude<keyof WorldSettings, "image" | "hour">;

export type SetupLight = {
  name: string;
  light: LightSettings;
  transform: Transform;
};

/** A complete lighting that can be used in any scene. */
export type LightingSetup = {
  lights: SetupLight[];
  world: WorldSettings;
  exposure: number;
};
