import { canHash, hashBundle } from "./bundle";
import { disposeModel, loadModel, type LoadedModel } from "./modelLoader";
import { AssetFileError } from "./storage";
import type { AssetBundle } from "./types";

/*
 * Keeps each model in memory once, also when many scene objects use it. A model
 * is freed a short time after its last user is gone.
 */

const KEEP_TIME = 15_000;

type Entry = {
  model: Promise<LoadedModel>;
  users: number;
  timer?: ReturnType<typeof setTimeout>;
};

const entries = new Map<string, Entry>();
let loadFile: (hash: string) => Promise<AssetBundle | null> = async () => null;

export function setModelSource(source: typeof loadFile) {
  loadFile = source;
}

/** Loads the files and makes sure that they did not change. */
export async function loadCheckedFile(hash: string): Promise<AssetBundle> {
  const bundle = await loadFile(hash);
  if (!bundle) throw new AssetFileError("missing");
  let isSame = true;
  try {
    // Hashes from an insecure page are random, so they cannot be checked.
    if (canHash() && hash.length === 64) {
      isSame = (await hashBundle(bundle)) === hash;
    }
  } catch {
    isSame = false;
  }
  if (!isSame) throw new AssetFileError("damaged");
  return bundle;
}

export function acquireModel(hash: string): Promise<LoadedModel> {
  let entry = entries.get(hash);
  if (!entry) {
    const model = loadCheckedFile(hash).then(loadModel);
    entry = { model, users: 0 };
    entries.set(hash, entry);
    // Try again next time, for example after the file was found.
    model.catch(() => entries.delete(hash));
  }
  clearTimeout(entry.timer);
  entry.users += 1;
  return entry.model;
}

export function releaseModel(hash: string) {
  const entry = entries.get(hash);
  if (!entry) return;
  entry.users -= 1;
  if (entry.users > 0) return;
  entry.timer = setTimeout(() => {
    if (entries.get(hash) === entry) entries.delete(hash);
    entry.model.then(disposeModel, () => {});
  }, KEEP_TIME);
}

export function cachedModelCount() {
  return entries.size;
}
