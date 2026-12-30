import { replaceTextureIds } from "../materials/style";
import type { Project } from "../project/types";
import type { AssetId } from "./types";

type RawObject = { asset?: { source?: unknown; id?: unknown } | null } | null;
type RawStyle = { textures?: unknown } | null;
type RawMaterial = { style?: RawStyle; start?: RawStyle } | null;

function valuesOf(value: unknown): unknown[] {
  return typeof value === "object" && value !== null
    ? Object.values(value)
    : [];
}

/** Finds the textures of a material style. */
export function textureIdsInStyle(style: unknown): string[] {
  return valuesOf((style as RawStyle)?.textures).flatMap((settings) => {
    const id = (settings as { assetId?: unknown } | null)?.assetId;
    return typeof id === "string" ? [id] : [];
  });
}

/**
 * Finds the library assets that a scene uses. The input is unknown on purpose,
 * because old backups and damaged projects also protect their assets.
 */
export function assetIdsInScene(scene: unknown): Set<AssetId> {
  const data = scene as {
    objects?: unknown;
    materials?: unknown;
    environment?: unknown;
    sequence?: unknown;
  } | null;
  const ids = new Set<AssetId>();
  for (const object of valuesOf(data?.objects) as RawObject[]) {
    const asset = object?.asset;
    if (asset?.source === "library" && typeof asset.id === "string") {
      ids.add(asset.id);
    }
  }
  for (const material of valuesOf(data?.materials) as RawMaterial[]) {
    for (const style of [material?.style, material?.start]) {
      textureIdsInStyle(style).forEach((id) => ids.add(id));
    }
  }
  const image = imageOfWorld(data?.environment);
  if (image) ids.add(image);
  animationSources(data?.sequence).forEach((id) => ids.add(id));
  return ids;
}

/** The models whose animations are in the timeline. */
function animationSources(sequence: unknown): AssetId[] {
  const { tracks } = (sequence ?? {}) as { tracks?: unknown };
  return valuesOf(tracks)
    .flatMap((track) => valuesOf((track as { clips?: unknown } | null)?.clips))
    .flatMap((clip) => {
      const { source } = (clip ?? {}) as {
        source?: { assetId?: unknown } | null;
      };
      return typeof source?.assetId === "string" ? [source.assetId] : [];
    });
}

/** The HDR image that a world uses. */
function imageOfWorld(world: unknown): AssetId | null {
  const image = (world as { image?: unknown } | null)?.image;
  return typeof image === "string" ? image : null;
}

/** The assets that a material or a lighting in the library needs. */
export function assetIdsInAsset(asset: unknown): AssetId[] {
  const { style, setup } = (asset ?? {}) as {
    style?: unknown;
    setup?: { world?: unknown } | null;
  };
  const image = imageOfWorld(setup?.world);
  return [...textureIdsInStyle(style), ...(image ? [image] : [])];
}

export function assetIdsInProject(project: unknown): Set<AssetId> {
  return assetIdsInScene((project as { scene?: unknown } | null)?.scene);
}

/** Points a project to other asset IDs, for example after an import. */
export function replaceAssetIds(
  project: Project,
  newIds: Map<AssetId, AssetId>,
): Project {
  if (newIds.size === 0) return project;
  const replace = (id: AssetId) => newIds.get(id) ?? id;
  const objects = Object.values(project.scene.objects).map((object) => {
    const { asset } = object;
    return asset?.source === "library"
      ? { ...object, asset: { ...asset, id: replace(asset.id) } }
      : object;
  });
  const { image } = project.scene.environment;
  const materials = Object.values(project.scene.materials).map((item) => ({
    ...item,
    style: replaceTextureIds(item.style, newIds),
    start: item.start && replaceTextureIds(item.start, newIds),
  }));
  const { sequence } = project.scene;
  const tracks = sequence.tracks.map((track) => ({
    ...track,
    clips: track.clips.map((clip) =>
      clip.kind === "animation"
        ? {
            ...clip,
            source: { ...clip.source, assetId: replace(clip.source.assetId) },
          }
        : clip,
    ),
  }));
  return {
    ...project,
    scene: {
      ...project.scene,
      sequence: { ...sequence, tracks },
      materials: Object.fromEntries(materials.map((item) => [item.id, item])),
      environment: {
        ...project.scene.environment,
        image: image && replace(image),
      },
      objects: Object.fromEntries(objects.map((item) => [item.id, item])),
    },
    assets: project.assets.map((asset) => ({
      ...asset,
      id: replace(asset.id),
    })),
  };
}
