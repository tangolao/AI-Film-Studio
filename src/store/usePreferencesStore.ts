import { create } from "zustand";
import { persist } from "zustand/middleware";

export const historyLimits = [25, 50, 100, 200, 500] as const;

export const assetSorts = ["name", "newest", "largest"] as const;
export type AssetSort = (typeof assetSorts)[number];
export type AssetView = "grid" | "list";

type PreferencesStore = {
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
  const { historyLimit, lastProjectId, assetView, assetSort } = (saved ??
    {}) as Record<string, unknown>;
  return {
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
      partialize: ({ historyLimit, lastProjectId, assetView, assetSort }) => ({
        assetView,
        assetSort,
        historyLimit,
        lastProjectId,
      }),
      merge: (saved, current) => ({ ...current, ...readSaved(saved) }),
    },
  ),
);
