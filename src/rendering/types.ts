import type { Size } from "../cinema/types";
import type { ShadowQuality } from "../lighting/types";

/* How the final image looks. These settings belong to the project. */

export const toneMappings = [
  "aces",
  "agx",
  "neutral",
  "cineon",
  "reinhard",
  "linear",
  "none",
] as const;
export type ToneMappingName = (typeof toneMappings)[number];

/** The shorter side of an exported image in pixels. */
export const exportSizes = ["view", 720, 1080, 1440, 2160, "custom"] as const;
export type ExportSize = (typeof exportSizes)[number];

/** "view" is the 3D view. "shot" is the camera of the current shot. */
export const exportSources = ["view", "active", "shot"] as const;
export type ExportSource = (typeof exportSources)[number];

export type EffectSettings = {
  bloom: {
    enabled: boolean;
    strength: number;
    radius: number;
    threshold: number;
  };
  /** Dark corners between surfaces, calculated from the image. */
  occlusion: { enabled: boolean; strength: number; radius: number };
  depthOfField: {
    enabled: boolean;
    /** Focuses on the point that the camera turns around. */
    auto: boolean;
    distance: number;
    /** How deep the sharp area is, in meters. */
    range: number;
    blur: number;
  };
  color: {
    brightness: number;
    contrast: number;
    saturation: number;
    /** From cool to warm. */
    warmth: number;
  };
  /** Colors the dark and the bright areas differently. */
  grade: { shadows: string; highlights: string; strength: number };
  vignette: { strength: number; softness: number };
};
export type EffectName = keyof EffectSettings;

export type RenderSettings = {
  toneMapping: ToneMappingName;
  exposure: number;
  shadowQuality: ShadowQuality;
  exportSource: ExportSource;
  /** Null keeps the shape of the camera or of the 3D view. */
  exportRatio: Size | null;
  exportSize: ExportSize;
  exportCustom: Size;
  /** Exports a PNG without the background. */
  transparent: boolean;
  effects: EffectSettings;
};
