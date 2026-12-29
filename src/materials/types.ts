/*
 * Materials as plain JSON data. Three.js materials are made from this data in
 * runtime.ts and are never saved.
 */

export type MaterialId = string;

export const materialTypes = ["standard", "physical", "toon", "unlit"] as const;
export type MaterialType = (typeof materialTypes)[number];

/** Everything that can be changed. Not every type uses every value. */
export type MaterialValues = {
  color: string;
  opacity: number;
  transparent: boolean;
  /** Pixels with less alpha than this are not drawn. Zero turns this off. */
  alphaTest: number;
  doubleSided: boolean;
  flatShading: boolean;
  roughness: number;
  metalness: number;
  emissive: string;
  emissiveIntensity: number;
  normalScale: number;
  aoIntensity: number;
  bumpScale: number;
  displacementScale: number;
  clearcoat: number;
  clearcoatRoughness: number;
  transmission: number;
  thickness: number;
  ior: number;
  /** How many steps of light a toon material has. */
  bands: number;
  /** How bright the darkest step is. */
  shade: number;
};
export type MaterialKey = keyof MaterialValues;

export const textureSlots = [
  "color",
  "normal",
  "roughness",
  "metalness",
  "ao",
  "emissive",
  "alpha",
  "bump",
  "displacement",
  "gradient",
] as const;
export type TextureSlot = (typeof textureSlots)[number];

export const textureWraps = ["repeat", "mirror", "clamp"] as const;
export const textureFilters = ["smooth", "sharp"] as const;

/** Where a texture from the library is on the surface. */
export type TextureSettings = {
  assetId: string;
  offset: [number, number];
  repeat: [number, number];
  /** In radians. */
  rotation: number;
  center: [number, number];
  wrap: (typeof textureWraps)[number];
  filter: (typeof textureFilters)[number];
  /** Turns the image upside down. The studio already handles GLTF images. */
  flipY: boolean;
};

/**
 * Describes a look. With the base "original" it only has the changes, and
 * everything else comes from the material of the model. With the base "blank" it
 * replaces the material completely.
 */
export type MaterialStyle = {
  base: "original" | "blank";
  /** Null keeps the type of the original material. */
  type: MaterialType | null;
  values: Partial<MaterialValues>;
  /** Null removes a texture that the original material has. */
  textures: Partial<Record<TextureSlot, TextureSettings | null>>;
};

/** A material in a scene. Objects point to it with its ID. */
export type SceneMaterial = {
  id: MaterialId;
  name: string;
  /**
   * Only shared materials belong to several objects. Other materials get a copy
   * when their object is duplicated.
   */
  shared: boolean;
  style: MaterialStyle;
  /** The look before the user changed it, such as a preset. Reset goes here. */
  start: MaterialStyle | null;
};

/**
 * The part of an object that a material is for: the whole object, one material
 * slot of the model, or one mesh. A mesh wins over a slot, and a slot wins over
 * the whole object.
 */
export type PartKey = "all" | `material:${number}` | `mesh:${number}`;

export type ObjectMaterials = Partial<Record<PartKey, MaterialId>>;

export const materialGroups = [
  "natural",
  "indoor",
  "character",
  "other",
  "custom",
] as const;
export type MaterialGroup = (typeof materialGroups)[number];
