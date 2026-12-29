import { create } from "zustand";
import { hasFile, type AssetId, type AssetRecord } from "../assets/types";
import { useProject } from "./useProjectStore";

export type FileProblem = "missing" | "damaged";

export type ImportJob = {
  id: number;
  name: string;
  stage: string;
  /** From 0 to 1. */
  progress: number;
  /** Set when the import failed. The job then stays until the user hides it. */
  error: string | null;
};

type AssetStore = {
  records: Record<AssetId, AssetRecord>;
  /** Files that cannot be used, by their hash. */
  problems: Record<string, FileProblem>;
  jobs: ImportJob[];
  /** Bytes that all model files use, and what the browser still offers. */
  storage: { used: number; free: number | null };
  /** Why the library cannot be used, for example without browser storage. */
  failure: string | null;
  /** The asset that is open in the preview. */
  openId: AssetId | null;
  setOpen: (id: AssetId | null) => void;
  setProblem: (hash: string, problem: FileProblem | null) => void;
};

// The library belongs to the browser, not to one project.
export const useAssets = create<AssetStore>((set) => ({
  records: {},
  problems: {},
  jobs: [],
  storage: { used: 0, free: null },
  failure: null,
  openId: null,
  setOpen: (openId) => set({ openId }),
  setProblem: (hash, problem) =>
    set(({ problems }) => {
      const next = { ...problems };
      if (problem) next[hash] = problem;
      else delete next[hash];
      return { problems: next };
    }),
}));

/**
 * Finds an asset in the library. When it is not there, the open project can
 * still describe it, so the scene can show which file is missing.
 */
export function findAsset(id: AssetId): AssetRecord | undefined {
  return (
    useAssets.getState().records[id] ??
    useProject.getState().assets.find((asset) => asset.id === id)
  );
}

export function useAsset(id: AssetId | null): AssetRecord | undefined {
  const inLibrary = useAssets((state) => (id ? state.records[id] : undefined));
  const inProject = useProject((state) =>
    state.assets.find((asset) => asset.id === id),
  );
  return inLibrary ?? inProject;
}

export function useFileProblem(asset?: AssetRecord): FileProblem | undefined {
  return useAssets((state) =>
    asset && hasFile(asset) ? state.problems[asset.fileHash] : undefined,
  );
}
