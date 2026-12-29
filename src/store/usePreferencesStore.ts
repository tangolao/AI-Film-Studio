import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  previewQualities,
  type PreviewQuality,
} from "../rendering/settings";

export const historyLimits = [25, 50, 100, 200, 500] as const;

export const assetSorts = ["name", "newest", "largest"] as const;
export type AssetSort = (typeof assetSorts)[number];
export type AssetView = "grid" | "list";

type PreferencesStore = {
  /** How detailed the 3D view is on this computer. Images ignore this. */
  previewQuality: PreviewQuality;
  setPreviewQuality: (quality: PreviewQuality) => void;
  assetView: AssetView;
  assetSort: AssetSort;
  setAssetView: (view: AssetView) => void;
  setAssetSort: (sort: AssetSort) => void;
  historyLimit: number;
  /** The project that opens after a page reload. */
  lastProjectId: string | null;
  setHistoryLimit: (limit: number) => void;
  setLastProjectId: (id: string | null) => void;
};

function readSaved(saved: unknown) {
  const { historyLimit, lastProjectId, assetView, assetSort, previewQuality } =
    (saved ?? {}) as Record<string, unknown>;
  return {
    previewQuality:
      previewQualities.find((quality) => quality === previewQuality) ??
      "balanced",
    assetView: assetView === "list" ? ("list" as const) : ("grid" as const),
    assetSort: assetSorts.find((sort) => sort === assetSort) ?? "name",
    historyLimit: historyLimits.find((limit) => limit === historyLimit) ?? 100,
    lastProjectId: typeof lastProjectId === "string" ? lastProjectId : null,
  };
}

// Small application settings only. Projects are in IndexedDB.
export const usePreferences = create<PreferencesStore>()(
  persist(
    (set) => ({
      previewQuality: "balanced",
      setPreviewQuality: (previewQuality) => set({ previewQuality }),
      assetView: "grid",
      assetSort: "name",
      setAssetView: (assetView) => set({ assetView }),
      setAssetSort: (assetSort) => set({ assetSort }),
      historyLimit: 100,
      lastProjectId: null,
      setHistoryLimit: (historyLimit) => set({ historyLimit }),
      setLastProjectId: (lastProjectId) => set({ lastProjectId }),
    }),
    {
      name: "ai-film-studio:preferences",
      version: 1,
      partialize: ({
        previewQuality,
        historyLimit,
        lastProjectId,
        assetView,
        assetSort,
      }) => ({
        previewQuality,
        assetView,
        assetSort,
        historyLimit,
        lastProjectId,
      }),
      merge: (saved, current) => ({ ...current, ...readSaved(saved) }),
    },
  ),
);
