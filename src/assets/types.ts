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

/** Planned categories. The studio cannot import these kinds of files yet. */
export const plannedCategories = [
  "materials",
  "textures",
  "animations",
] as const;

/** Only models work now. Textures, audio, and HDRI files can follow. */
export const assetTypes = ["model"] as const;
export type AssetType = (typeof assetTypes)[number];

export const assetFormats = ["glb", "gltf"] as const;
export type AssetFormat = (typeof assetFormats)[number];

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

export type AssetRecord = {
  id: AssetId;
  type: AssetType;
  name: string;
  category: AssetCategory;
  tags: string[];
  description: string;
  fileName: string;
  format: AssetFormat;
  /** All files together, in bytes. */
  size: number;
  /** The key of the binary files. Assets with equal files share one copy. */
  fileHash: string;
  hasThumbnail: boolean;
  createdAt: string;
  modifiedAt: string;
  source: AssetSource;
  model: ModelInfo;
};

/** The original files of an asset. Their content is never changed. */
export type AssetBundle = {
  /** The path of the GLB or GLTF file. */
  main: string;
  files: { path: string; data: Blob }[];
};
