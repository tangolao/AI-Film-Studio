import { parseSetup } from "../lighting/schema";
import { parseStyle } from "../materials/schema";
import { materialGroups } from "../materials/types";
import {
  anyText,
  choice,
  color,
  date,
  fail,
  flag,
  id,
  list,
  number,
  record,
  text,
  vector,
} from "../project/checks";
import {
  assetCategories,
  assetFormats,
  assetOrigins,
  assetTypes,
  hdriFormats,
  textureFormats,
  type AssetBase,
  type AssetRecord,
  type ModelInfo,
} from "./types";

const HASH = /^[0-9a-f]{16,64}$/;

export function isHash(value: unknown): value is string {
  return typeof value === "string" && HASH.test(value);
}

function count(value: unknown, path: string) {
  return number(value, path, 0);
}

function modelInfo(value: unknown, path: string): ModelInfo {
  const data = record(value, path);
  const bounds = record(data.bounds, `${path}.bounds`);
  return {
    bounds: {
      min: vector(bounds.min, `${path}.bounds.min`),
      max: vector(bounds.max, `${path}.bounds.max`),
    },
    meshes: count(data.meshes, `${path}.meshes`),
    triangles: count(data.triangles, `${path}.triangles`),
    vertices: count(data.vertices, `${path}.vertices`),
    materials: list(data.materials, `${path}.materials`, (item, itemPath) => {
      const material = record(item, itemPath);
      return {
        name: anyText(material.name, `${itemPath}.name`),
        type: text(material.type, `${itemPath}.type`),
        color:
          material.color === null
            ? null
            : color(material.color, `${itemPath}.color`),
        textures: list(material.textures, `${itemPath}.textures`, text),
      };
    }),
    textures: list(data.textures, `${path}.textures`, (item, itemPath) => {
      const texture = record(item, itemPath);
      return {
        name: anyText(texture.name, `${itemPath}.name`),
        width: count(texture.width, `${itemPath}.width`),
        height: count(texture.height, `${itemPath}.height`),
      };
    }),
    clips: list(data.clips, `${path}.clips`, (item, itemPath) => {
      const clip = record(item, itemPath);
      return {
        name: anyText(clip.name, `${itemPath}.name`),
        duration: count(clip.duration, `${itemPath}.duration`),
        tracks: count(clip.tracks, `${itemPath}.tracks`),
      };
    }),
    skeletons: list(data.skeletons, `${path}.skeletons`, (item, itemPath) => ({
      bones: list(record(item, itemPath).bones, `${itemPath}.bones`, anyText),
    })),
    morphTargets: list(
      data.morphTargets,
      `${path}.morphTargets`,
      (item, itemPath) => {
        const target = record(item, itemPath);
        return {
          mesh: anyText(target.mesh, `${itemPath}.mesh`),
          names: list(target.names, `${itemPath}.names`, anyText),
        };
      },
    ),
    missingFiles: list(data.missingFiles, `${path}.missingFiles`, anyText),
  };
}

/** Checks one asset record from a project, a package, or the database. */
export function parseAssetRecord(value: unknown, path: string): AssetRecord {
  const data = record(value, path);
  const source = record(data.source, `${path}.source`);
  const base: AssetBase = {
    id: id(data.id, `${path}.id`),
    name: text(data.name, `${path}.name`),
    tags: list(
      data.tags,
      `${path}.tags`,
      (item, itemPath) => text(item, itemPath, 40),
      50,
    ),
    description: anyText(data.description, `${path}.description`),
    hasThumbnail: flag(data.hasThumbnail, `${path}.hasThumbnail`),
    createdAt: date(data.createdAt, `${path}.createdAt`),
    modifiedAt: date(data.modifiedAt, `${path}.modifiedAt`),
    source: {
      origin: choice(source.origin, assetOrigins, `${path}.source.origin`),
      author: anyText(source.author, `${path}.source.author`),
      license: anyText(source.license, `${path}.source.license`),
      url: anyText(source.url, `${path}.source.url`),
    },
  };
  const type = choice(data.type, assetTypes, `${path}.type`);
  if (type === "material") {
    return {
      ...base,
      type,
      group: choice(data.group, materialGroups, `${path}.group`),
      style: parseStyle(data.style, `${path}.style`),
    };
  }
  if (type === "lighting") {
    return { ...base, type, setup: parseSetup(data.setup, `${path}.setup`) };
  }

  if (!isHash(data.fileHash)) fail(`${path}.fileHash`, "is not a valid hash");
  const file = {
    fileName: text(data.fileName, `${path}.fileName`, 300),
    size: count(data.size, `${path}.size`),
    fileHash: data.fileHash,
  };
  if (type === "texture" || type === "hdri") {
    const size = record(data.texture, `${path}.texture`);
    const texture = {
      width: number(size.width, `${path}.texture.width`, 1),
      height: number(size.height, `${path}.texture.height`, 1),
    };
    const image = { ...base, ...file, texture };
    return type === "hdri"
      ? {
          ...image,
          type,
          format: choice(data.format, hdriFormats, `${path}.format`),
        }
      : {
          ...image,
          type,
          format: choice(data.format, textureFormats, `${path}.format`),
        };
  }
  return {
    ...base,
    ...file,
    type,
    category: choice(data.category, assetCategories, `${path}.category`),
    format: choice(data.format, assetFormats, `${path}.format`),
    model: modelInfo(data.model, `${path}.model`),
  };
}
