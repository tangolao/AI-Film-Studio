/*
 * The browser database of the studio. Projects and assets share it, so one
 * transaction can check if a project still needs an asset.
 *
 * - projects, projectInfo, backups: see project/indexedDbStorage.ts
 * - assets: small asset records
 * - assetFiles: the original model files, stored once under their hash
 * - assetThumbnails: preview images
 */

const DATABASE = "ai-film-studio";
const DATABASE_VERSION = 2;
const OPEN_TIMEOUT = 5000;

export type StoreName =
  | "projects"
  | "projectInfo"
  | "backups"
  | "assets"
  | "assetFiles"
  | "assetThumbnails";

function upgrade(database: IDBDatabase, oldVersion: number) {
  if (oldVersion < 1) {
    database.createObjectStore("projects", { keyPath: "id" });
    database.createObjectStore("projectInfo", { keyPath: "id" });
    database
      .createObjectStore("backups", { keyPath: "key", autoIncrement: true })
      .createIndex("projectId", "projectId");
    database.createObjectStore("assets", { keyPath: "id" });
  }
  if (oldVersion < 2) {
    database.createObjectStore("assetFiles", { keyPath: "hash" });
    database.createObjectStore("assetThumbnails", { keyPath: "id" });
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, DATABASE_VERSION);
    const timer = setTimeout(
      () => reject(new Error("The browser database did not respond.")),
      OPEN_TIMEOUT,
    );
    request.onupgradeneeded = ({ oldVersion }) =>
      upgrade(request.result, oldVersion);
    request.onsuccess = () => {
      clearTimeout(timer);
      resolve(request.result);
    };
    request.onerror = () => {
      clearTimeout(timer);
      reject(request.error ?? new Error("The browser database failed."));
    };
  });
}

export function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

let connection: Promise<IDBDatabase> | null = null;

function connect() {
  connection ??= openDatabase().then(
    (database) => {
      const forget = () => {
        connection = null;
      };
      database.onclose = forget;
      // Let another tab with a newer studio version upgrade the database.
      database.onversionchange = () => {
        database.close();
        forget();
      };
      return database;
    },
    (error: unknown) => {
      // Try again on the next call.
      connection = null;
      throw error;
    },
  );
  return connection;
}

/**
 * Runs work in one transaction. If anything fails, nothing is written. The work
 * must only wait for database requests, or the transaction ends too early.
 */
export async function runTransaction<T>(
  stores: StoreName[],
  mode: IDBTransactionMode,
  work: (transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  const database = await connect();
  const transaction = database.transaction(stores, mode, {
    durability: "strict",
  });
  const done = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("The save was stopped."));
  });
  // The error from the work is more useful than the abort that follows it.
  done.catch(() => {});

  try {
    const value = await work(transaction);
    await done;
    return value;
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      // The transaction already ended.
    }
    throw error;
  }
}

export function storageMessage(error: unknown) {
  if (error instanceof DOMException && error.name === "QuotaExceededError") {
    return "The browser has no storage space left.";
  }
  return error instanceof Error ? error.message : "Unknown storage problem.";
}
