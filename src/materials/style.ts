import type {
  MaterialKey,
  MaterialStyle,
  MaterialType,
  MaterialValues,
  TextureSettings,
  TextureSlot,
} from "./types";

/* Pure helpers for material data. */

export const defaultValues: MaterialValues = {
  color: "#c9c5bd",
  opacity: 1,
  transparent: false,
  alphaTest: 0,
  doubleSided: false,
  flatShading: false,
  roughness: 0.6,
  metalness: 0,
  emissive: "#000000",
  emissiveIntensity: 1,
  normalScale: 1,
  aoIntensity: 1,
  bumpScale: 1,
  displacementScale: 0.05,
  clearcoat: 0,
  clearcoatRoughness: 0,
  transmission: 0,
  thickness: 0,
  ior: 1.5,
  bands: 3,
  shade: 0.45,
};

/** The lowest and highest value of every number. */
export const valueLimits = {
  opacity: [0, 1],
  alphaTest: [0, 1],
  roughness: [0, 1],
  metalness: [0, 1],
  emissiveIntensity: [0, 20],
  normalScale: [0, 5],
  aoIntensity: [0, 3],
  bumpScale: [0, 20],
  displacementScale: [0, 10],
  clearcoat: [0, 1],
  clearcoatRoughness: [0, 1],
  transmission: [0, 1],
  thickness: [0, 100],
  ior: [1, 2.333],
  bands: [2, 8],
  shade: [0, 1],
} satisfies Partial<Record<MaterialKey, [number, number]>>;

const everyType: MaterialKey[] = [
  "color",
  "opacity",
  "transparent",
  "alphaTest",
  "doubleSided",
];
const litTypes: MaterialKey[] = [
  "emissive",
  "emissiveIntensity",
  "normalScale",
  "aoIntensity",
  "bumpScale",
  "displacementScale",
  "flatShading",
];

/** The values that each type of material uses. */
export const typeValues: Record<MaterialType, MaterialKey[]> = {
  standard: [...everyType, "roughness", "metalness", ...litTypes],
  physical: [
    ...everyType,
    "roughness",
    "metalness",
    ...litTypes,
    "clearcoat",
    "clearcoatRoughness",
    "transmission",
    "thickness",
    "ior",
  ],
  toon: [...everyType, ...litTypes, "bands", "shade"],
  unlit: [...everyType, "aoIntensity"],
};

const litTextures: TextureSlot[] = [
  "color",
  "normal",
  "ao",
  "emissive",
  "alpha",
  "bump",
  "displacement",
];

export const typeTextures: Record<MaterialType, TextureSlot[]> = {
  standard: [...litTextures, "roughness", "metalness"],
  physical: [...litTextures, "roughness", "metalness"],
  toon: [...litTextures, "gradient"],
  unlit: ["color", "ao", "alpha"],
};

export const originalStyle: MaterialStyle = {
  base: "original",
  type: null,
  values: {},
  textures: {},
};

export function blankStyle(
  type: MaterialType,
  values: MaterialStyle["values"] = {},
  textures: MaterialStyle["textures"] = {},
): MaterialStyle {
  return { base: "blank", type, values, textures };
}

export function createTextureSettings(assetId: string): TextureSettings {
  return {
    assetId,
    offset: [0, 0],
    repeat: [1, 1],
    rotation: 0,
    center: [0.5, 0.5],
    wrap: "repeat",
    filter: "smooth",
    flipY: false,
  };
}

/** The library textures that a style needs. */
export function textureIdsOf({ textures }: MaterialStyle): string[] {
  return Object.values(textures).flatMap((item) => item?.assetId ?? []);
}

/** Points the textures of a style to other asset IDs. */
export function replaceTextureIds(
  style: MaterialStyle,
  newIds: Map<string, string>,
): MaterialStyle {
  const textures = Object.entries(style.textures).map(([slot, settings]) => [
    slot,
    settings && {
      ...settings,
      assetId: newIds.get(settings.assetId) ?? settings.assetId,
    },
  ]);
  return { ...style, textures: Object.fromEntries(textures) };
}

/** What the original material of a model is, as far as the studio can edit it. */
export type OriginalMaterial = {
  name: string;
  type: MaterialType;
  values: MaterialValues;
  /** The points of the shape have their own colors. */
  hasPaint: boolean;
  /** The textures inside the model, with a short description. */
  textures: Partial<Record<TextureSlot, string>>;
};

/** The final values of a style on top of its original material. */
export function resolveStyle(
  style: MaterialStyle,
  original: OriginalMaterial | null,
) {
  const base = style.base === "original" ? original : null;
  return {
    type: style.type ?? base?.type ?? "standard",
    values: { ...(base?.values ?? defaultValues), ...style.values },
    /** Textures from the model that are still in use. */
    embedded: Object.fromEntries(
      Object.entries(base?.textures ?? {}).filter(
        ([slot]) => style.textures[slot as TextureSlot] === undefined,
      ),
    ) as Partial<Record<TextureSlot, string>>,
  };
}
export type ResolvedStyle = ReturnType<typeof resolveStyle>;

const valueNames: Partial<Record<MaterialKey, string>> = {
  roughness: "roughness",
  metalness: "metalness",
  emissive: "emissive light",
  clearcoat: "clearcoat",
  transmission: "transmission",
};

/** Names what a material loses when it becomes another type. */
export function lostByType(
  { type, values, embedded }: ResolvedStyle,
  textures: MaterialStyle["textures"],
  next: MaterialType,
): string[] {
  const lost = typeValues[type]
    .filter(
      (key) =>
        valueNames[key] &&
        !typeValues[next].includes(key) &&
        values[key] !== defaultValues[key],
    )
    .map((key) => valueNames[key] as string);
  const used = typeTextures[type].filter(
    (slot) => embedded[slot] !== undefined || textures[slot],
  );
  const lostTextures = used
    .filter((slot) => !typeTextures[next].includes(slot))
    .map((slot) => `${slot} texture`);
  return [...new Set([...lost, ...lostTextures])];
}
