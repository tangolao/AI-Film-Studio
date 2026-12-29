import type { Backup, StoredProject } from "../project/storage";
import { result, runTransaction } from "../storage/database";
import { assetIdsInAsset, assetIdsInProject } from "./references";
import { parseAssetRecord } from "./schema";
import { AssetInUseError, type AssetStorage } from "./storage";
import { hasFile, type AssetBundle } from "./types";

type StoredFile = AssetBundle & { hash: string };

function projectName(data: unknown) {
  const name = (data as { name?: unknown } | null)?.name;
  return typeof name === "string" ? name : "a project";
}

/** Names the projects and backups that need an asset. */
async function usersOf(transaction: IDBTransaction, id: string) {
  const users = new Set<string>();
  const projects = await result<StoredProject[]>(
    transaction.objectStore("projects").getAll(),
  );
  for (const { data } of projects) {
    if (assetIdsInProject(data).has(id)) users.add(projectName(data));
  }
  const backups = await result<Backup[]>(
    transaction.objectStore("backups").getAll(),
  );
  for (const { data } of backups) {
    if (assetIdsInProject(data).has(id)) {
      users.add(`a backup of ${projectName(data)}`);
    }
  }
  // Materials and lightings in the library also need their images.
  const assets = await result<{ name?: unknown; type?: unknown }[]>(
    transaction.objectStore("assets").getAll(),
  );
  for (const asset of assets) {
    if (assetIdsInAsset(asset).includes(id)) {
      users.add(`the ${String(asset.type)} ${String(asset.name)}`);
    }
  }
  return [...users];
}

export function createIndexedDbAssetStorage(): AssetStorage {
  return {
    list: () =>
      runTransaction(["assets"], "readonly", async (transaction) => {
        const stored = await result<unknown[]>(
          transaction.objectStore("assets").getAll(),
        );
        return stored.flatMap((item) => {
          try {
            return parseAssetRecord(item, "asset");
          } catch {
            // Leave out damaged records. Nothing is deleted.
            return [];
          }
        });
      }),

    save: (asset, bundle, thumbnail) =>
      runTransaction(
        ["assets", "assetFiles", "assetThumbnails"],
        "readwrite",
        async (transaction) => {
          transaction.objectStore("assets").put(asset);
          if (bundle && hasFile(asset)) {
            const file: StoredFile = { hash: asset.fileHash, ...bundle };
            transaction.objectStore("assetFiles").put(file);
          }
          if (thumbnail) {
            transaction
              .objectStore("assetThumbnails")
              .put({ id: asset.id, image: thumbnail });
          }
        },
      ),

    fileHashes: () =>
      runTransaction(["assetFiles"], "readonly", async (transaction) => {
        const keys = await result(
          transaction.objectStore("assetFiles").getAllKeys(),
        );
        return keys.map(String);
      }),

    loadFile: (hash) =>
      runTransaction(["assetFiles"], "readonly", async (transaction) => {
        const file = await result<StoredFile | undefined>(
          transaction.objectStore("assetFiles").get(hash),
        );
        return file ? { main: file.main, files: file.files } : null;
      }),

    loadThumbnail: (id) =>
      runTransaction(["assetThumbnails"], "readonly", async (transaction) => {
        const stored = await result<{ image: Blob } | undefined>(
          transaction.objectStore("assetThumbnails").get(id),
        );
        return stored?.image ?? null;
      }),

    remove: (id) =>
      runTransaction(
        ["assets", "assetFiles", "assetThumbnails", "projects", "backups"],
        "readwrite",
        async (transaction) => {
          const users = await usersOf(transaction, id);
          if (users.length > 0) throw new AssetInUseError(users);

          const assets = transaction.objectStore("assets");
          const stored = await result<{ id: string; fileHash: string }[]>(
            assets.getAll(),
          );
          const hash = stored.find((item) => item.id === id)?.fileHash;
          const isShared = stored.some(
            (item) => item.id !== id && item.fileHash === hash,
          );
          assets.delete(id);
          transaction.objectStore("assetThumbnails").delete(id);
          if (hash && !isShared) {
            transaction.objectStore("assetFiles").delete(hash);
          }
        },
      ),
  };
}
