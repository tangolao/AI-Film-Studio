import { createId } from "../scene/factory";
import { storageMessage } from "../storage/database";
import { findAsset, useAssets, type ImportJob } from "../store/useAssetStore";
import { useHistory } from "../store/useHistoryStore";
import { useProject } from "../store/useProjectStore";
import { useScene } from "../store/useSceneStore";
import { analyzeModel } from "./analyzeModel";
import {
  bundleSize,
  groupFiles,
  hashBundle,
  type ImportFile,
} from "./bundle";
import { ModelFileError } from "./gltfFile";
import { setModelSource } from "./modelCache";
import { disposeModel, loadModel } from "./modelLoader";
import { assetIdsInScene } from "./references";
import { AssetInUseError, type AssetStorage } from "./storage";
import { renderThumbnail } from "./thumbnail";
import type {
  AssetBundle,
  AssetId,
  AssetRecord,
  AssetSource,
  ModelInfo,
} from "./types";

/*
 * Everything the user can do with the asset library. Components call these
 * functions. Only this file talks to the asset storage.
 */

export const MAX_MODEL_SIZE = 300 * 1024 * 1024;

let storage: AssetStorage;

/* Reading */

/** Reads the library again, for example after another tab changed it. */
export async function refreshLibrary() {
  const [list, hashes] = await Promise.all([
    storage.list(),
    storage.fileHashes(),
  ]);
  const stored = new Set(hashes);
  const { problems: known } = useAssets.getState();
  // Missing files are checked again. Damaged files stay marked.
  const problems = Object.fromEntries(
    Object.entries(known).filter(
      ([hash, problem]) => problem === "damaged" && stored.has(hash),
    ),
  );
  const described = [...list, ...useProject.getState().assets];
  for (const { fileHash } of described) {
    if (!stored.has(fileHash)) problems[fileHash] = "missing";
  }

  const sizes = new Map(
    list
      .filter(({ fileHash }) => stored.has(fileHash))
      .map(({ fileHash, size }) => [fileHash, size]),
  );
  useAssets.setState({
    records: Object.fromEntries(list.map((asset) => [asset.id, asset])),
    problems,
    storage: {
      used: [...sizes.values()].reduce((total, size) => total + size, 0),
      free: await freeSpace(),
    },
    failure: null,
  });
}

export async function startLibrary(assetStorage: AssetStorage) {
  storage = assetStorage;
  setModelSource((hash) => storage.loadFile(hash));
  try {
    await refreshLibrary();
  } catch (error) {
    useAssets.setState({ failure: storageMessage(error) });
  }
}

export function loadThumbnail(id: AssetId) {
  return storage.loadThumbnail(id);
}

export function loadBundle(hash: string) {
  return storage.loadFile(hash);
}

async function freeSpace(): Promise<number | null> {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return quota === undefined ? null : Math.max(0, quota - (usage ?? 0));
  } catch {
    return null;
  }
}

/** Asks the browser not to delete the files when the disk is almost full. */
function keepStorage() {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return;
  navigator.storage.persist().catch(() => {});
}

/* Import */

type ReadModel = {
  bundle: AssetBundle;
  hash: string;
  info: ModelInfo;
  source: Pick<AssetSource, "author" | "license" | "url">;
  thumbnail: Blob | null;
};

/** Checks a model by loading it completely. Nothing is stored yet. */
export async function readModel(
  bundle: AssetBundle,
  onStage: (stage: string, progress: number) => void = () => {},
): Promise<ReadModel> {
  const main = bundle.files.find((file) => file.path === bundle.main);
  if (main && main.data.size > MAX_MODEL_SIZE) {
    throw new ModelFileError("The file is larger than 300 MB.");
  }

  onStage("Reading the model", 0.2);
  const model = await loadModel(bundle);
  try {
    onStage("Checking the model", 0.55);
    // Keep only the files that the model uses.
    const used: AssetBundle = {
      main: bundle.main,
      files: bundle.files.filter((file) => model.usedPaths.has(file.path)),
    };
    if (bundleSize(used) > MAX_MODEL_SIZE) {
      throw new ModelFileError("The model and its files are over 300 MB.");
    }
    const info = analyzeModel(model);
    if (info.meshes === 0) {
      throw new ModelFileError("There are no 3D shapes in this file.");
    }
    const hash = await hashBundle(used);
    onStage("Making a preview", 0.75);
    const thumbnail = await renderThumbnail(model);
    return { bundle: used, hash, info, source: model.source, thumbnail };
  } finally {
    disposeModel(model);
  }
}

function baseName(path: string) {
  return path.split("/").at(-1) ?? path;
}

function nameFromFile(path: string) {
  const name = baseName(path)
    .replace(/\.(glb|gltf)$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();
  return (name || "Model").slice(0, 200);
}

export type AssetDetails = Pick<
  AssetRecord,
  "name" | "category" | "tags" | "description"
> & { source: AssetSource };

function createRecord(model: ReadModel, details: Partial<AssetDetails>) {
  const now = new Date().toISOString();
  const { main } = model.bundle;
  const record: AssetRecord = {
    id: createId(),
    type: "model",
    name: nameFromFile(main),
    category: "uncategorized",
    tags: [],
    description: "",
    fileName: baseName(main).slice(0, 300),
    format: /\.gltf$/i.test(main) ? "gltf" : "glb",
    size: bundleSize(model.bundle),
    fileHash: model.hash,
    hasThumbnail: model.thumbnail !== null,
    createdAt: now,
    modifiedAt: now,
    source: { origin: "import", ...model.source },
    model: model.info,
    ...details,
  };
  return record;
}

async function saveAsset(
  asset: AssetRecord,
  bundle?: AssetBundle,
  thumbnail?: Blob | null,
) {
  if (bundle) {
    const free = await freeSpace();
    if (free !== null && free < bundleSize(bundle) * 1.1) {
      throw new Error("The browser has not enough storage space left.");
    }
  }
  await storage.save(asset, bundle, thumbnail);
  useAssets.setState(({ records }) => ({
    records: { ...records, [asset.id]: asset },
  }));
  if (bundle) useAssets.getState().setProblem(asset.fileHash, null);
}

let nextJobId = 1;

function startJob(name: string) {
  const id = nextJobId;
  nextJobId += 1;
  const job: ImportJob = {
    id,
    name,
    stage: "Waiting",
    progress: 0,
    error: null,
  };
  useAssets.setState(({ jobs }) => ({ jobs: [...jobs, job] }));
  return {
    update: (patch: Partial<ImportJob>) =>
      useAssets.setState(({ jobs }) => ({
        jobs: jobs.map((item) =>
          item.id === id ? { ...item, ...patch } : item,
        ),
      })),
    remove: () => dismissJob(id),
  };
}

export function dismissJob(id: number) {
  useAssets.setState(({ jobs }) => ({
    jobs: jobs.filter((job) => job.id !== id),
  }));
}

export type ImportResult = {
  added: AssetRecord[];
  /** Assets that were already in the library. */
  existing: AssetRecord[];
  failed: number;
};

/** Imports models one after another. One bad file does not stop the others. */
export async function importBundles(
  bundles: { bundle: AssetBundle; details?: Partial<AssetDetails> }[],
): Promise<ImportResult> {
  const result: ImportResult = { added: [], existing: [], failed: 0 };
  const jobs = bundles.map(({ bundle }) => startJob(baseName(bundle.main)));

  for (const [index, { bundle, details = {} }] of bundles.entries()) {
    const job = jobs[index];
    try {
      const model = await readModel(bundle, (stage, progress) =>
        job.update({ stage, progress }),
      );
      const same = Object.values(useAssets.getState().records).find(
        (asset) => asset.fileHash === model.hash,
      );
      if (same) {
        // This also brings back a file that was missing or damaged.
        if (useAssets.getState().problems[same.fileHash]) {
          await saveAsset(same, model.bundle, model.thumbnail);
        }
        result.existing.push(same);
      } else {
        job.update({ stage: "Saving", progress: 0.9 });
        const asset = createRecord(model, details);
        await saveAsset(asset, model.bundle, model.thumbnail);
        result.added.push(asset);
      }
      job.remove();
    } catch (error) {
      result.failed += 1;
      job.update({ error: storageMessage(error), progress: 1 });
    }
  }
  if (result.added.length > 0) keepStorage();
  await refreshLibrary().catch(() => {});
  return result;
}

export function importFiles(files: ImportFile[]): Promise<ImportResult> {
  return importBundles(groupFiles(files).map((bundle) => ({ bundle })));
}

/* Changes */

export async function updateAsset(
  id: AssetId,
  patch: Partial<AssetDetails>,
  thumbnail?: Blob,
) {
  const asset = useAssets.getState().records[id];
  if (!asset) return;
  await saveAsset(
    {
      ...asset,
      ...patch,
      hasThumbnail: asset.hasThumbnail || thumbnail !== undefined,
      modifiedAt: new Date().toISOString(),
    },
    undefined,
    thumbnail,
  );
}

/** Makes a second entry with its own details. Both use the same files. */
export async function duplicateAsset(id: AssetId) {
  const asset = useAssets.getState().records[id];
  if (!asset) return;
  const now = new Date().toISOString();
  const thumbnail = await storage.loadThumbnail(id);
  await saveAsset(
    {
      ...asset,
      id: createId(),
      name: `${asset.name} copy`.slice(0, 200),
      createdAt: now,
      modifiedAt: now,
    },
    undefined,
    thumbnail,
  );
}

/** Where the open project needs an asset. Saved projects are checked later. */
function userInSession(id: AssetId): string | null {
  const { name } = useProject.getState();
  if (assetIdsInScene(useScene.getState()).has(id)) return name;

  const { entries, gesture } = useHistory.getState();
  const steps = entries.flatMap(({ before, after }) => [before, after]);
  if (gesture) steps.push(gesture.before);
  return steps.some(({ scene }) => assetIdsInScene(scene).has(id))
    ? `the undo history of ${name}`
    : null;
}

/**
 * Deletes an asset. Throws AssetInUseError when the open scene, its undo
 * history, a saved project, or a backup needs it.
 */
export async function deleteAsset(id: AssetId) {
  const user = userInSession(id);
  if (user !== null) throw new AssetInUseError([user]);
  await storage.remove(id);
  await refreshLibrary();
}

export type RelinkResult = "restored" | "different" | "replaced";

/**
 * Connects an asset with a file again. A file with other content is only used
 * when `allowDifferent` is true, because it can look different in every scene.
 */
export async function relinkAsset(
  id: AssetId,
  files: ImportFile[],
  allowDifferent = false,
): Promise<RelinkResult> {
  const asset = findAsset(id);
  const [bundle] = groupFiles(files);
  if (!asset) throw new Error("The asset is not known any more.");
  if (!bundle) throw new Error("Choose a GLB or GLTF file.");

  const model = await readModel(bundle);
  const isSame = model.hash === asset.fileHash;
  if (!isSame && !allowDifferent) return "different";

  await saveAsset(
    isSame
      ? { ...asset, hasThumbnail: model.thumbnail !== null }
      : {
          ...asset,
          fileName: baseName(model.bundle.main).slice(0, 300),
          format: /\.gltf$/i.test(model.bundle.main) ? "gltf" : "glb",
          size: bundleSize(model.bundle),
          fileHash: model.hash,
          hasThumbnail: model.thumbnail !== null,
          modifiedAt: new Date().toISOString(),
          model: model.info,
        },
    model.bundle,
    model.thumbnail,
  );
  await refreshLibrary();
  return isSame ? "restored" : "replaced";
}

/* Projects and packages */

/** Describes the assets of a scene for the project file. */
export function describeAssets(scene: unknown): AssetRecord[] {
  return [...assetIdsInScene(scene)].flatMap((id) => findAsset(id) ?? []);
}

export type PackedAsset = {
  asset: AssetRecord;
  bundle: AssetBundle | null;
  thumbnail: Blob | null;
};

/**
 * Adds the assets of a package to the library. Returns the new ID for each
 * asset that the library already had, or whose ID is used by another file.
 */
export async function addPackedAssets(
  packed: PackedAsset[],
): Promise<Map<AssetId, AssetId>> {
  const newIds = new Map<AssetId, AssetId>();
  for (const { asset, bundle, thumbnail } of packed) {
    const { records, problems } = useAssets.getState();
    const withSameId = records[asset.id];
    const same =
      withSameId?.fileHash === asset.fileHash
        ? withSameId
        : Object.values(records).find(
            (item) => item.fileHash === asset.fileHash,
          );

    if (same) {
      if (same.id !== asset.id) newIds.set(asset.id, same.id);
      if (bundle && problems[same.fileHash]) await saveAsset(same, bundle);
      continue;
    }
    // Without a file, the project still describes what is missing.
    if (!bundle) continue;
    const id = withSameId ? createId() : asset.id;
    if (id !== asset.id) newIds.set(asset.id, id);
    await saveAsset(
      { ...asset, id, hasThumbnail: thumbnail !== null },
      bundle,
      thumbnail,
    );
  }
  if (packed.length > 0) keepStorage();
  await refreshLibrary();
  return newIds;
}
