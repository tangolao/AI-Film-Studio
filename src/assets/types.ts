import type { LightingSetup } from "../lighting/types";
import type { MaterialGroup, MaterialStyle } from "../materials/types";
import type { Vector } from "../scene/types";

/*
 * Describes imported files. An asset record is plain JSON and is separate from
 * the binary files, which are stored once under their hash. Scene objects only
 * keep the asset ID.
 */

export type AssetId = string;

export const assetCategories = [
  "characters",
  "animals",
  "environments",
  "buildings",
  "furniture",
  "props",
  "vehicles",
  "nature",
  "uncategorized",
] as const;
export type AssetCategory = (typeof assetCategories)[number];

/** Planned category. The studio cannot import these files alone yet. */
export const plannedCategories = ["animations"] as const;

export const assetTypes = [
  "model",
  "texture",
  "material",
  "hdri",
  "lighting",
] as const;
export type AssetType = (typeof assetTypes)[number];

export const assetFormats = ["glb", "gltf"] as const;
export type AssetFormat = (typeof assetFormats)[number];

export const textureFormats = ["png", "jpeg", "webp"] as const;
export type TextureFormat = (typeof textureFormats)[number];

export const hdriFormats = ["hdr", "exr"] as const;
export type HdriFormat = (typeof hdriFormats)[number];

export const assetOrigins = ["import", "starter"] as const;

export type AssetSource = {
  origin: (typeof assetOrigins)[number];
  author: string;
  license: string;
  /** The page that the file came from. It is only shown, never loaded. */
  url: string;
};

export type MaterialInfo = {
  name: string;
  type: string;
  color: string | null;
  textures: string[];
};

export type ClipInfo = { name: string; duration: number; tracks: number };

/** Everything the studio found in a model file. */
export type ModelInfo = {
  bounds: { min: Vector; max: Vector };
  meshes: number;
  triangles: number;
  vertices: number;
  materials: MaterialInfo[];
  textures: { name: string; width: number; height: number }[];
  clips: ClipInfo[];
  skeletons: { bones: string[] }[];
  morphTargets: { mesh: string; names: string[] }[];
  /** Texture files that were not found during the import. */
  missingFiles: string[];
};

/** What all assets have. */
export type AssetBase = {
  id: AssetId;
  name: string;
  tags: string[];
  description: string;
  hasThumbnail: boolean;
  createdAt: string;
  modifiedAt: string;
  source: AssetSource;
};

/** The binary files of an asset. */
type FileDetails = {
  fileName: string;
  /** All files together, in bytes. */
  size: number;
  /** The key of the binary files. Assets with equal files share one copy. */
  fileHash: string;
};

export type ModelAsset = AssetBase &
  FileDetails & {
    type: "model";
    category: AssetCategory;
    format: AssetFormat;
    model: ModelInfo;
  };

export type TextureInfo = { width: number; height: number };

export type TextureAsset = AssetBase &
  FileDetails & {
    type: "texture";
    format: TextureFormat;
    texture: TextureInfo;
  };

/** An image of a whole place with real brightness, for light and reflections. */
export type HdriAsset = AssetBase &
  FileDetails & {
    type: "hdri";
    format: HdriFormat;
    texture: TextureInfo;
  };

/** Lights and a world that can be used in any scene. */
export type LightingAsset = AssetBase & {
  type: "lighting";
  setup: LightingSetup;
};

/** A reusable look. It has no files, but it can use texture assets. */
export type MaterialAsset = AssetBase & {
  type: "material";
  group: MaterialGroup;
  style: MaterialStyle;
};

export type FileAsset = ModelAsset | TextureAsset | HdriAsset;
export type AssetRecord = FileAsset | MaterialAsset | LightingAsset;

export function hasFile(asset: AssetRecord): asset is FileAsset {
  return asset.type !== "material" && asset.type !== "lighting";
}

/** The original files of an asset. Their content is never changed. */
export type AssetBundle = {
  /** The path of the GLB or GLTF file. */
  main: string;
  files: { path: string; data: Blob }[];
};
