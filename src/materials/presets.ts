import { blankStyle, createTextureSettings } from "./style";
import type {
  MaterialGroup,
  MaterialStyle,
  MaterialType,
  MaterialValues,
  TextureSettings,
  TextureSlot,
} from "./types";

/*
 * Starter materials. They are simple approximations with colors and patterns.
 * There is no simulation of hair, cloth, skin light, or moving water.
 */

/** The images in public/textures/starter, made by tools/buildStarterTextures. */
export const starterTextures = {
  "wood-color": "Wood color",
  "wood-height": "Wood relief",
  "stone-color": "Stone color",
  "stone-height": "Stone relief",
  "sand-height": "Sand relief",
  "grass-color": "Grass color",
  "grass-height": "Grass relief",
  "soil-color": "Soil color",
  "soil-height": "Soil relief",
  "plaster-height": "Plaster relief",
  "leather-height": "Leather relief",
  "fabric-height": "Fabric weave",
  "fur-height": "Fur strands",
  "water-height": "Water ripples",
} as const;
export type StarterTexture = keyof typeof starterTextures;

type TextureUse = { file: StarterTexture; repeat?: number };

export type MaterialPreset = {
  name: string;
  group: MaterialGroup;
  description: string;
  type: MaterialType;
  values: Partial<MaterialValues>;
  textures?: Partial<Record<TextureSlot, TextureUse>>;
};

export const materialPresets: MaterialPreset[] = [
  {
    name: "Wood",
    group: "natural",
    description: "Wooden boards with a light relief.",
    type: "standard",
    values: { color: "#ffffff", roughness: 0.7, bumpScale: 3 },
    textures: { color: { file: "wood-color" }, bump: { file: "wood-height" } },
  },
  {
    name: "Stone",
    group: "natural",
    description: "Gray stones with joints.",
    type: "standard",
    values: { color: "#ffffff", roughness: 0.92, bumpScale: 6 },
    textures: { color: { file: "stone-color" }, bump: { file: "stone-height" } },
  },
  {
    name: "Sand",
    group: "natural",
    description: "Warm sand with soft waves.",
    type: "standard",
    values: { color: "#e3c48f", roughness: 1, bumpScale: 4 },
    textures: { bump: { file: "sand-height" } },
  },
  {
    name: "Grass",
    group: "natural",
    description: "A flat grass pattern for the ground, without real blades.",
    type: "standard",
    values: { color: "#ffffff", roughness: 1, bumpScale: 5 },
    textures: {
      color: { file: "grass-color", repeat: 2 },
      bump: { file: "grass-height", repeat: 2 },
    },
  },
  {
    name: "Soil",
    group: "natural",
    description: "Dark earth with small clumps.",
    type: "standard",
    values: { color: "#ffffff", roughness: 1, bumpScale: 7 },
    textures: { color: { file: "soil-color" }, bump: { file: "soil-height" } },
  },
  {
    name: "Painted wall",
    group: "indoor",
    description: "Matte wall paint on plaster.",
    type: "standard",
    values: { color: "#efe0c6", roughness: 0.95, bumpScale: 1.5 },
    textures: { bump: { file: "plaster-height" } },
  },
  {
    name: "Ceramic",
    group: "indoor",
    description: "Smooth glazed ceramic.",
    type: "physical",
    values: {
      color: "#f4efe6",
      roughness: 0.35,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    },
  },
  {
    name: "Plastic",
    group: "indoor",
    description: "Colorful, slightly glossy plastic.",
    type: "standard",
    values: { color: "#e2553f", roughness: 0.38 },
  },
  {
    name: "Fabric",
    group: "indoor",
    description: "Woven furniture fabric. The surface does not move like cloth.",
    type: "standard",
    values: { color: "#5f8f8d", roughness: 1, bumpScale: 4 },
    textures: { bump: { file: "fabric-height", repeat: 2 } },
  },
  {
    name: "Leather",
    group: "indoor",
    description: "Brown leather with a fine grain.",
    type: "physical",
    values: {
      color: "#7a4527",
      roughness: 0.55,
      clearcoat: 0.25,
      clearcoatRoughness: 0.45,
      bumpScale: 3,
    },
    textures: { bump: { file: "leather-height", repeat: 2 } },
  },
  {
    name: "Stylized skin",
    group: "character",
    description:
      "Soft cartoon skin with a warm glow. It does not let light through like real skin.",
    type: "standard",
    values: {
      color: "#dc9f76",
      roughness: 0.68,
      emissive: "#7a2f1c",
      emissiveIntensity: 0.16,
    },
  },
  {
    name: "Stylized fur",
    group: "character",
    description: "A painted fur surface with strand lines, without real hairs.",
    type: "standard",
    values: { color: "#e08a3c", roughness: 1, bumpScale: 5 },
    textures: { bump: { file: "fur-height", repeat: 2 } },
  },
  {
    name: "Cartoon eyes",
    group: "character",
    description: "Dark and wet for pupils. Change the color for the iris.",
    type: "physical",
    values: {
      color: "#241812",
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
    },
  },
  {
    name: "Clothing fabric",
    group: "character",
    description: "Fine fabric for shirts and trousers.",
    type: "standard",
    values: { color: "#3f6fb0", roughness: 0.95, bumpScale: 2 },
    textures: { bump: { file: "fabric-height", repeat: 4 } },
  },
  {
    name: "Metal",
    group: "other",
    description:
      "Brushed light metal. It looks better when the scene has reflections.",
    type: "standard",
    values: { color: "#d7dadd", roughness: 0.34, metalness: 0.7 },
  },
  {
    name: "Glass",
    group: "other",
    description:
      "Clear glass that shows the objects behind it. It takes extra time to draw.",
    type: "physical",
    values: {
      color: "#eef8fa",
      roughness: 0.04,
      transmission: 1,
      thickness: 0.3,
      ior: 1.5,
    },
  },
  {
    name: "Rubber",
    group: "other",
    description: "Dark, matte rubber.",
    type: "standard",
    values: { color: "#2d2d30", roughness: 0.9 },
  },
  {
    name: "Water",
    group: "other",
    description: "A still water surface with ripples, without a simulation.",
    type: "physical",
    values: {
      color: "#4f9fae",
      roughness: 0.08,
      opacity: 0.82,
      transparent: true,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      bumpScale: 3,
    },
    textures: { bump: { file: "water-height" } },
  },
  {
    name: "Light",
    group: "other",
    description: "A glowing surface. It does not light other objects.",
    type: "standard",
    values: {
      color: "#fff1d6",
      roughness: 1,
      emissive: "#ffd08a",
      emissiveIntensity: 1.6,
    },
  },
  {
    name: "Toon",
    group: "other",
    description: "Cartoon shading with three steps of light.",
    type: "toon",
    values: { color: "#f0a04b", bands: 3, shade: 0.45 },
  },
  {
    name: "Toon skin",
    group: "character",
    description: "Cartoon shading with two soft steps for faces and hands.",
    type: "toon",
    values: { color: "#eab08a", bands: 2, shade: 0.7 },
  },
  {
    name: "Toon fur",
    group: "character",
    description: "Cartoon shading with four steps for animals.",
    type: "toon",
    values: { color: "#e8913f", bands: 4, shade: 0.4 },
  },
];

/** Builds the style of a preset with the texture assets in the library. */
export function presetStyle(
  { type, values, textures = {} }: MaterialPreset,
  assetIds: Map<StarterTexture, string>,
): MaterialStyle {
  const settings: [string, TextureSettings][] = [];
  for (const [slot, { file, repeat = 1 }] of Object.entries(textures)) {
    const assetId = assetIds.get(file);
    if (!assetId) continue;
    settings.push([
      slot,
      { ...createTextureSettings(assetId), repeat: [repeat, repeat] },
    ]);
  }
  return blankStyle(type, values, Object.fromEntries(settings));
}

/** Colors that fit together, for quick choices. */
export const palettes: { name: string; colors: string[] }[] = [
  {
    name: "Fur",
    colors: ["#e08a3c", "#fbe9cf", "#8d8f95", "#3a3433", "#a9683c", "#f4f1ea"],
  },
  {
    name: "Skin",
    colors: ["#f7d3ba", "#eab08a", "#d99a6c", "#b57447", "#8a5232", "#5b3522"],
  },
  {
    name: "Clothes",
    colors: ["#d94f43", "#2f8f8b", "#33415e", "#e9b44c", "#7a5ba6", "#f0ede6"],
  },
  {
    name: "Nature",
    colors: ["#6fa352", "#3d7355", "#8a6244", "#d8cbb2", "#a9d8ee", "#4f9fae"],
  },
];
