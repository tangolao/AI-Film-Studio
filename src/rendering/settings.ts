import type { RenderSettings } from "./types";

export const defaultRender: RenderSettings = {
  toneMapping: "aces",
  exposure: 1,
  shadowQuality: "medium",
  exportSource: "view",
  exportRatio: null,
  exportSize: "view",
  exportCustom: { width: 1920, height: 1080 },
  transparent: false,
  effects: {
    bloom: { enabled: false, strength: 0.4, radius: 0.5, threshold: 1 },
    occlusion: { enabled: false, strength: 1, radius: 0.4 },
    depthOfField: {
      enabled: false,
      auto: true,
      distance: 5,
      range: 1.5,
      blur: 0.5,
    },
    color: { brightness: 0, contrast: 0, saturation: 0, warmth: 0 },
    grade: { shadows: "#1c3a5e", highlights: "#ffcf8f", strength: 0 },
    vignette: { strength: 0, softness: 0.5 },
  },
};

export const renderLimits = {
  exposure: [0, 10],
  bloom: { strength: [0, 3], radius: [0, 1], threshold: [0, 10] },
  occlusion: { strength: [0, 4], radius: [0.01, 5] },
  depthOfField: { distance: [0.01, 1000], range: [0, 100], blur: [0, 1] },
  color: {
    brightness: [-1, 1],
    contrast: [-1, 1],
    saturation: [-1, 1],
    warmth: [-1, 1],
  },
  grade: { strength: [0, 1] },
  vignette: { strength: [0, 1], softness: [0, 1] },
} as const;

/** The sides of an image with a custom size, in pixels. */
export const exportLimits = [16, 8192] as const;

/* Preview quality. It belongs to this computer and never to the project. */

export const previewQualities = [
  "performance",
  "balanced",
  "high",
  "cinematic",
] as const;
export type PreviewQuality = (typeof previewQualities)[number];

export type QualityProfile = {
  /** The most pixels for one point of the screen. */
  pixelRatio: number;
  /** The largest shadow map in the preview. */
  shadowSize: number;
  /** Smooths edges when effects are on. */
  samples: number;
  /** Ambient occlusion and depth of field need the most time. */
  heavyEffects: boolean;
};

export const qualityProfiles: Record<PreviewQuality, QualityProfile> = {
  performance: {
    pixelRatio: 1,
    shadowSize: 512,
    samples: 0,
    heavyEffects: false,
  },
  balanced: {
    pixelRatio: 1.5,
    shadowSize: 2048,
    samples: 4,
    heavyEffects: true,
  },
  high: { pixelRatio: 2, shadowSize: 4096, samples: 4, heavyEffects: true },
  cinematic: { pixelRatio: 2, shadowSize: 4096, samples: 8, heavyEffects: true },
};

/** Exported images always use everything that the project asks for. */
export const exportProfile = qualityProfiles.cinematic;
