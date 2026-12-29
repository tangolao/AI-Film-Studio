import type {
  LightKey,
  LightSettings,
  LightType,
  ShadowQuality,
  ShadowSettings,
  WorldSettings,
} from "./types";

/* Start values, limits, and what each type of light can do. */

export const defaultShadow: ShadowSettings = {
  enabled: true,
  resolution: "auto",
  bias: -0.0005,
  normalBias: 0.02,
  radius: 2,
  strength: 1,
  size: 12,
  near: 0.1,
  far: 60,
};

const base: LightSettings = {
  type: "point",
  enabled: true,
  color: "#ffffff",
  kelvin: null,
  groundColor: "#8a8d90",
  intensity: 1,
  distance: 0,
  decay: 2,
  angle: Math.PI / 6,
  penumbra: 0.4,
  width: 1.5,
  height: 1,
  aimDistance: 4,
  shadow: defaultShadow,
};

const starts: Record<LightType, Partial<LightSettings>> = {
  directional: { intensity: 3 },
  // A point light needs six shadow maps, so its shadow starts turned off.
  point: { intensity: 20, shadow: { ...defaultShadow, enabled: false, bias: -0.002 } },
  spot: { intensity: 80 },
  area: { intensity: 8 },
  hemisphere: { intensity: 1 },
  ambient: { intensity: 0.5 },
};

export function createLightSettings(
  type: LightType,
  values: Partial<LightSettings> = {},
): LightSettings {
  return structuredClone({ ...base, ...starts[type], ...values, type });
}

/** Three.js can only calculate shadows for these types. */
export function canCastShadow(type: LightType) {
  return type === "directional" || type === "point" || type === "spot";
}

/** Ambient light comes from everywhere, so its place does not matter. */
export function hasPlace(type: LightType) {
  return type !== "ambient" && type !== "hemisphere";
}

export function hasDirection(type: LightType) {
  return type === "directional" || type === "spot" || type === "area";
}

export const typeKeys: Record<LightType, LightKey[]> = {
  directional: [],
  point: ["distance", "decay"],
  spot: ["angle", "penumbra", "distance", "decay"],
  area: ["width", "height"],
  hemisphere: ["groundColor"],
  ambient: [],
};

export const lightLimits = {
  intensity: [0, 100_000],
  distance: [0, 10_000],
  decay: [0, 4],
  angle: [0.01, Math.PI / 2],
  penumbra: [0, 1],
  width: [0.01, 1000],
  height: [0.01, 1000],
  aimDistance: [0.01, 10_000],
} as const;

export const shadowLimits = {
  bias: [-0.05, 0.05],
  normalBias: [0, 1],
  radius: [0, 20],
  strength: [0, 1],
  size: [0.1, 1000],
  near: [0.01, 1000],
  far: [0.1, 10_000],
} as const;

export const qualitySizes: Record<ShadowQuality, number> = {
  low: 512,
  medium: 1024,
  high: 2048,
  ultra: 4096,
};

/** The original look of the gray studio. */
export const studioWorld: WorldSettings = {
  background: { mode: "color", color: "#3c4044", intensity: 1, blur: 0 },
  sky: { top: "#4f86c6", horizon: "#cfe3f1", ground: "#7d7a72", glow: 0.4 },
  ambient: { color: "#ffffff", groundColor: "#8a8d90", intensity: 1.6 },
  sun: {
    enabled: true,
    color: "#ffffff",
    intensity: 3,
    // The same direction as the light in the first versions of the studio.
    azimuth: 53.13,
    elevation: 54.46,
    shadow: { ...defaultShadow, enabled: false },
  },
  reflections: { source: "none", intensity: 1, rotation: 0 },
  image: null,
  fog: { mode: "none", color: "#3c4044", near: 10, far: 60, density: 0.03 },
  hour: null,
};

/** The original look of River Run. */
export const riverWorld: WorldSettings = {
  ...studioWorld,
  background: { mode: "color", color: "#f6d5ae", intensity: 1, blur: 0 },
  sky: { top: "#8fb6cf", horizon: "#f6d5ae", ground: "#668f95", glow: 0.5 },
  ambient: { color: "#fff8ec", groundColor: "#668f95", intensity: 1.6 },
  sun: { ...studioWorld.sun, color: "#ffdfad" },
  fog: { mode: "linear", color: "#f6d5ae", near: 7, far: 31, density: 0.05 },
};

/** New scenes also have shadows and soft reflections. */
export const newWorld: WorldSettings = {
  ...studioWorld,
  ambient: { ...studioWorld.ambient, intensity: 1.1 },
  sun: { ...studioWorld.sun, shadow: defaultShadow },
  reflections: { source: "studio", intensity: 0.5, rotation: 0 },
};
