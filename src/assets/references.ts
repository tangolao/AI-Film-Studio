import type { Project } from "../project/types";
import type { AssetId } from "./types";

type RawObject = { asset?: { source?: unknown; id?: unknown } | null };

/**
 * Finds the library assets that a scene uses. The input is unknown on purpose,
 * because old backups and damaged projects also protect their assets.
 */
export function assetIdsInScene(scene: unknown): Set<AssetId> {
  const objects = (scene as { objects?: unknown } | null)?.objects;
  const ids = new Set<AssetId>();
  if (typeof objects !== "object" || objects === null) return ids;

  for (const object of Object.values(objects) as (RawObject | null)[]) {
    const asset = object?.asset;
    if (asset?.source === "library" && typeof asset.id === "string") {
      ids.add(asset.id);
    }
  }
  return ids;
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
  return {
    ...project,
    scene: {
      ...project.scene,
      objects: Object.fromEntries(objects.map((item) => [item.id, item])),
    },
    assets: project.assets.map((asset) => ({
      ...asset,
      id: replace(asset.id),
    })),
  };
}
