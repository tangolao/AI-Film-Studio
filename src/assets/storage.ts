import type { AssetBundle, AssetId, AssetRecord } from "./types";

/**
 * Where the asset library is kept. Records, binary files, and thumbnails are
 * separate, so a list of assets never loads the large files.
 */
export type AssetStorage = {
  list: () => Promise<AssetRecord[]>;
  /** Saves a record. Use no bundle when the files are already stored. */
  save: (
    asset: AssetRecord,
    bundle?: AssetBundle,
    thumbnail?: Blob | null,
  ) => Promise<void>;
  /** The keys of all stored files. */
  fileHashes: () => Promise<string[]>;
  loadFile: (hash: string) => Promise<AssetBundle | null>;
  loadThumbnail: (id: AssetId) => Promise<Blob | null>;
  /**
   * Removes a record. The files stay while another asset uses them. Throws
   * AssetInUseError when a saved project or a backup needs the asset.
   */
  remove: (id: AssetId) => Promise<void>;
};

export class AssetInUseError extends Error {
  constructor(projects: string[]) {
    super(`It is used by ${projects.join(", ")}.`);
    this.name = "AssetInUseError";
  }
}

export class AssetFileError extends Error {
  readonly reason: "missing" | "damaged";

  constructor(reason: "missing" | "damaged") {
    super(
      reason === "missing"
        ? "The model file is not in this browser."
        : "The stored model file is damaged.",
    );
    this.name = "AssetFileError";
    this.reason = reason;
  }
}
