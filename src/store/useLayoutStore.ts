import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  clampSize,
  defaultCollapsed,
  defaultSizes,
  panelIds,
  type PanelFlags,
  type PanelId,
  type PanelSizes,
} from "../utils/workspaceLayout";

export const sceneTabs = ["objects", "assets", "shots", "history"] as const;
export type SceneTab = (typeof sceneTabs)[number];

type SavedLayout = {
  sizes: PanelSizes;
  collapsed: PanelFlags;
  sceneTab: SceneTab;
};

type LayoutStore = SavedLayout & {
  setSize: (panel: PanelId, size: number) => void;
  toggle: (panel: PanelId) => void;
  setSceneTab: (tab: SceneTab) => void;
  resetLayout: () => void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// Local storage can hold old or edited data, so check every value.
function readSavedLayout(saved: unknown): SavedLayout {
  const sizes = { ...defaultSizes };
  const collapsed = { ...defaultCollapsed };
  let sceneTab: SceneTab = "objects";

  if (isRecord(saved)) {
    sceneTab = sceneTabs.find((tab) => tab === saved.sceneTab) ?? sceneTab;

    for (const panel of panelIds) {
      const size = isRecord(saved.sizes) ? saved.sizes[panel] : undefined;
      const flag = isRecord(saved.collapsed)
        ? saved.collapsed[panel]
        : undefined;

      if (typeof size === "number" && Number.isFinite(size)) {
        sizes[panel] = clampSize(panel, size);
      }
      if (typeof flag === "boolean") collapsed[panel] = flag;
    }
  }

  return { sizes, collapsed, sceneTab };
}

export const useLayout = create<LayoutStore>()(
  persist(
    (set) => ({
      sizes: defaultSizes,
      collapsed: defaultCollapsed,
      sceneTab: "objects",
      setSize: (panel, size) =>
        set((state) => ({
          sizes: { ...state.sizes, [panel]: clampSize(panel, size) },
        })),
      toggle: (panel) =>
        set((state) => ({
          collapsed: { ...state.collapsed, [panel]: !state.collapsed[panel] },
        })),
      setSceneTab: (sceneTab) => set({ sceneTab }),
      resetLayout: () =>
        set({
          sizes: { ...defaultSizes },
          collapsed: { ...defaultCollapsed },
        }),
    }),
    {
      name: "ai-film-studio:workspace",
      version: 1,
      partialize: ({ sizes, collapsed, sceneTab }): SavedLayout => ({
        sizes,
        collapsed,
        sceneTab,
      }),
      merge: (saved, current) => ({ ...current, ...readSavedLayout(saved) }),
    },
  ),
);
