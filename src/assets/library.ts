import { decodeHdri, MAX_HDRI_FILE, readHdriHeader } from "../lighting/hdri";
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
  isHdriPath,
  isImagePath,
  type ImportFile,
} from "./bundle";
import { ModelFileError } from "./gltfFile";
import { ImageFileError, MAX_TEXTURE_FILE, readImageHeader } from "./imageFile";
import { renderHdriThumbnail } from "./lightingThumbnail";
import { setModelSource } from "./modelCache";
import { disposeModel, loadModel } from "./modelLoader";
import { assetIdsInScene } from "./references";
import { AssetInUseError, type AssetStorage } from "./storage";
import {
  renderImageThumbnail,
  renderMaterialThumbnail,
  renderThumbnail,
} from "./thumbnail";
import {
  hasFile,
  type AssetBase,
  type AssetBundle,
  type AssetId,
  type AssetRecord,
  type AssetSource,
  type FileAsset,
  type HdriAsset,
  type LightingAsset,
  type MaterialAsset,
  type ModelAsset,
  type ModelInfo,
  type TextureAsset,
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
  const described = [...list, ...useProject.getState().assets].filter(hasFile);
  for (const { fileHash } of described) {
    if (!stored.has(fileHash)) problems[fileHash] = "missing";
  }

  const sizes = new Map(
    list
      .filter(hasFile)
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

type OnStage = (stage: string, progress: number) => void;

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
  onStage: OnStage = () => {},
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
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();
  return (name || "Model").slice(0, 200);
}

export type AssetDetails = Pick<
  AssetRecord,
  "name" | "tags" | "description" | "source"
>;
/** Details that only some assets have. */
export type ModelDetails = AssetDetails & Pick<ModelAsset, "category">;
export type MaterialDetails = AssetDetails &
  Pick<MaterialAsset, "group" | "style">;

function createBase(): AssetBase {
  const now = new Date().toISOString();
  return {
    id: createId(),
    name: "",
    tags: [],
    description: "",
    hasThumbnail: false,
    createdAt: now,
    modifiedAt: now,
    source: { origin: "import", author: "", license: "", url: "" },
  };
}

function modelFile({ bundle, hash, info }: ReadModel) {
  return {
    fileName: baseName(bundle.main).slice(0, 300),
    format: /\.gltf$/i.test(bundle.main) ? ("gltf" as const) : ("glb" as const),
    size: bundleSize(bundle),
    fileHash: hash,
    model: info,
  };
}

/** A file that was checked and can be saved. */
type CheckedFile = {
  bundle: AssetBundle;
  thumbnail: Blob | null;
  asset: FileAsset;
};

async function checkModel(
  bundle: AssetBundle,
  details: Partial<ModelDetails>,
  onStage?: OnStage,
): Promise<CheckedFile> {
  const model = await readModel(bundle, onStage);
  const base = createBase();
  const asset: ModelAsset = {
    ...base,
    type: "model",
    name: nameFromFile(bundle.main),
    category: "uncategorized",
    source: { ...base.source, ...model.source },
    ...details,
    hasThumbnail: model.thumbnail !== null,
    ...modelFile(model),
  };
  return { bundle: model.bundle, thumbnail: model.thumbnail, asset };
}

async function checkTexture(
  file: ImportFile,
  details: Partial<AssetDetails>,
  onStage?: OnStage,
): Promise<CheckedFile> {
  if (file.data.size > MAX_TEXTURE_FILE) {
    throw new ImageFileError("The image file is larger than 60 MB.");
  }
  onStage?.("Checking the image", 0.3);
  // The size is in the first bytes, so a huge image is never unpacked.
  const { format, width, height } = readImageHeader(
    await file.data.arrayBuffer(),
  );
  const data = new Blob([file.data], { type: `image/${format}` });
  const thumbnail = await renderImageThumbnail(data);
  const bundle = { main: file.path, files: [{ path: file.path, data }] };
  const asset: TextureAsset = {
    ...createBase(),
    type: "texture",
    name: nameFromFile(file.path),
    ...details,
    hasThumbnail: thumbnail !== null,
    fileName: baseName(file.path).slice(0, 300),
    format,
    size: data.size,
    fileHash: await hashBundle(bundle),
    texture: { width, height },
  };
  return { bundle, thumbnail, asset };
}

async function checkHdri(
  file: ImportFile,
  details: Partial<AssetDetails>,
  onStage?: OnStage,
): Promise<CheckedFile> {
  if (file.data.size > MAX_HDRI_FILE) {
    throw new ImageFileError("The HDR image is larger than 200 MB.");
  }
  onStage?.("Checking the HDR image", 0.3);
  const data = await file.data.arrayBuffer();
  const { format, width, height } = readHdriHeader(data);
  // Unpacking proves that the whole image is good.
  const texture = await decodeHdri(data);
  const thumbnail = await renderHdriThumbnail(texture);
  texture.dispose();
  const bundle = {
    main: file.path,
    files: [{ path: file.path, data: file.data }],
  };
  const asset: HdriAsset = {
    ...createBase(),
    type: "hdri",
    name: nameFromFile(file.path),
    ...details,
    hasThumbnail: thumbnail !== null,
    fileName: baseName(file.path).slice(0, 300),
    format,
    size: file.data.size,
    fileHash: await hashBundle(bundle),
    texture: { width, height },
  };
  return { bundle, thumbnail, asset };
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
  if (bundle && hasFile(asset)) {
    useAssets.getState().setProblem(asset.fileHash, null);
  }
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
  added: FileAsset[];
  /** Assets that were already in the library. */
  existing: FileAsset[];
  failed: number;
};

/** Imports files one after another. One bad file does not stop the others. */
async function importAll(
  items: { name: string; check: (onStage: OnStage) => Promise<CheckedFile> }[],
): Promise<ImportResult> {
  const result: ImportResult = { added: [], existing: [], failed: 0 };
  const jobs = items.map(({ name }) => startJob(baseName(name)));

  for (const [index, { check }] of items.entries()) {
    const job = jobs[index];
    try {
      const { asset, bundle, thumbnail } = await check((stage, progress) =>
        job.update({ stage, progress }),
      );
      const same = findByFile(asset);
      if (same) {
        // This also brings back a file that was missing or damaged.
        if (useAssets.getState().problems[same.fileHash]) {
          await saveAsset(same, bundle, thumbnail);
        }
        result.existing.push(same);
      } else {
        job.update({ stage: "Saving", progress: 0.9 });
        await saveAsset(asset, bundle, thumbnail);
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

/** Finds an asset in the library that has the same file. */
function findByFile({ fileHash, type }: FileAsset) {
  return Object.values(useAssets.getState().records)
    .filter(hasFile)
    .find((asset) => asset.fileHash === fileHash && asset.type === type);
}

export function importBundles(
  bundles: { bundle: AssetBundle; details?: Partial<ModelDetails> }[],
): Promise<ImportResult> {
  return importAll(
    bundles.map(({ bundle, details = {} }) => ({
      name: bundle.main,
      check: (onStage) => checkModel(bundle, details, onStage),
    })),
  );
}

export function importTextures(
  textures: { file: ImportFile; details?: Partial<AssetDetails> }[],
): Promise<ImportResult> {
  return importAll(
    textures.map(({ file, details = {} }) => ({
      name: file.path,
      check: (onStage) => checkTexture(file, details, onStage),
    })),
  );
}

export function importHdris(files: ImportFile[]): Promise<ImportResult> {
  return importAll(
    files.map((file) => ({
      name: file.path,
      check: (onStage) => checkHdri(file, {}, onStage),
    })),
  );
}

/** Imports models and images. Images next to a GLTF file belong to the model. */
export async function importFiles(files: ImportFile[]): Promise<ImportResult> {
  const hasGltf = files.some(({ path }) => /\.gltf$/i.test(path));
  const images = hasGltf ? [] : files.filter(({ path }) => isImagePath(path));
  const models = await importBundles(
    groupFiles(files).map((bundle) => ({ bundle })),
  );
  const hdris = files.filter(({ path }) => isHdriPath(path));
  const results = [
    models,
    images.length > 0 &&
      (await importTextures(images.map((file) => ({ file })))),
    hdris.length > 0 && (await importHdris(hdris)),
  ].filter((result) => result !== false);
  return {
    added: results.flatMap((result) => result.added),
    existing: results.flatMap((result) => result.existing),
    failed: results.reduce((total, result) => total + result.failed, 0),
  };
}

/** Saves a look as a reusable material. */
export async function createMaterialAsset(
  details: Partial<MaterialDetails> & Pick<MaterialAsset, "name" | "style">,
): Promise<MaterialAsset> {
  const thumbnail = await renderMaterialThumbnail(details.style);
  const asset: MaterialAsset = {
    ...createBase(),
    type: "material",
    group: "custom",
    ...details,
    hasThumbnail: thumbnail !== null,
  };
  await saveAsset(asset, undefined, thumbnail);
  return asset;
}

/** Saves lights and a world, so other scenes can use them. */
export async function createLightingAsset(
  details: Pick<LightingAsset, "name" | "setup">,
  thumbnail: Blob | null,
): Promise<LightingAsset> {
  const asset: LightingAsset = {
    ...createBase(),
    type: "lighting",
    ...details,
    hasThumbnail: thumbnail !== null,
  };
  await saveAsset(asset, undefined, thumbnail);
  return asset;
}

/* Changes */

export async function updateAsset(
  id: AssetId,
  patch: Partial<ModelDetails & MaterialDetails>,
  thumbnail?: Blob | null,
) {
  const asset = useAssets.getState().records[id];
  if (!asset) return;
  const changed = {
    ...asset,
    ...patch,
    hasThumbnail: asset.hasThumbnail || !!thumbnail,
    modifiedAt: new Date().toISOString(),
  } as AssetRecord;
  await saveAsset(changed, undefined, thumbnail);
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
  if (!asset || !hasFile(asset)) {
    throw new Error("The asset is not known any more.");
  }
  const found = await checkReplacement(asset, files);
  const isSame = found.asset.fileHash === asset.fileHash;
  if (!isSame && !allowDifferent) return "different";

  const { name, tags, description, source, createdAt } = asset;
  await saveAsset(
    isSame
      ? { ...asset, hasThumbnail: found.thumbnail !== null }
      : {
          ...found.asset,
          ...(asset.type === "model" && { category: asset.category }),
          ...{ id, name, tags, description, source, createdAt },
        },
    found.bundle,
    found.thumbnail,
  );
  await refreshLibrary();
  return isSame ? "restored" : "replaced";
}

function checkReplacement({ type }: FileAsset, files: ImportFile[]) {
  if (type === "texture") {
    const file = files.find(({ path }) => isImagePath(path));
    if (!file) throw new Error("Choose a PNG, JPEG, or WebP image.");
    return checkTexture(file, {});
  }
  if (type === "hdri") {
    const file = files.find(({ path }) => isHdriPath(path));
    if (!file) throw new Error("Choose an HDR or EXR image.");
    return checkHdri(file, {});
  }
  const [bundle] = groupFiles(files);
  if (!bundle) throw new Error("Choose a GLB or GLTF file.");
  return checkModel(bundle, {});
}

/* Projects and packages */

/** Describes the assets of a scene for the project file. */
export function describeAssets(scene: unknown): AssetRecord[] {
  return [...assetIdsInScene(scene)].flatMap((id) => findAsset(id) ?? []);
}

export type PackedAsset = {
  asset: FileAsset;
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
      withSameId?.type === asset.type &&
      withSameId.fileHash === asset.fileHash
        ? withSameId
        : findByFile(asset);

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
