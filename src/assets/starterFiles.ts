import { importBundles, type ImportResult } from "./library";
import {
  starterAssets,
  starterAuthor,
  starterLicense,
  type StarterAsset,
} from "./starter/catalog";
import type { ModelAsset } from "./types";

/* Loads the files that come with the studio. */

export async function loadPublicFile(path: string): Promise<Blob> {
  const response = await fetch(`${import.meta.env.BASE_URL}${path}`);
  if (!response.ok) throw new Error(`${path} was not found.`);
  return response.blob();
}

/** Imports starter models through the normal import. */
export async function importStarterModels(
  assets: StarterAsset[],
): Promise<ImportResult> {
  return importBundles(
    await Promise.all(
      assets.map(async ({ file, ...details }) => ({
        bundle: {
          main: file,
          files: [
            { path: file, data: await loadPublicFile(`models/starter/${file}`) },
          ],
        },
        details: {
          ...details,
          source: {
            origin: "starter" as const,
            author: starterAuthor,
            license: starterLicense,
            url: "",
          },
        },
      })),
    ),
  );
}

/** Makes sure that the library has these models. Finds them by file name. */
export async function requireStarterModels(
  files: string[],
): Promise<Map<string, ModelAsset>> {
  const models = new Map<string, ModelAsset>();
  for (const asset of starterAssets.filter(({ file }) => files.includes(file))) {
    // One at a time, because the user can have the same file with a new name.
    const { added, existing } = await importStarterModels([asset]);
    const model = added[0] ?? existing[0];
    if (model?.type !== "model") {
      throw new Error(`The model ${asset.name} could not be added.`);
    }
    models.set(asset.file, model);
  }
  return models;
}
