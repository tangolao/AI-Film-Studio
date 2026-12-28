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

type SavedLayout = { sizes: PanelSizes; collapsed: PanelFlags };

type LayoutStore = SavedLayout & {
  setSize: (panel: PanelId, size: number) => void;
  toggle: (panel: PanelId) => void;
  resetLayout: () => void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// Local storage can hold old or edited data, so check every value.
function readSavedLayout(saved: unknown): SavedLayout {
  const sizes = { ...defaultSizes };
  const collapsed = { ...defaultCollapsed };

  if (isRecord(saved)) {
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

  return { sizes, collapsed };
}

export const useLayout = create<LayoutStore>()(
  persist(
    (set) => ({
      sizes: defaultSizes,
      collapsed: defaultCollapsed,
      setSize: (panel, size) =>
        set((state) => ({
          sizes: { ...state.sizes, [panel]: clampSize(panel, size) },
        })),
      toggle: (panel) =>
        set((state) => ({
          collapsed: { ...state.collapsed, [panel]: !state.collapsed[panel] },
        })),
      resetLayout: () =>
        set({
          sizes: { ...defaultSizes },
          collapsed: { ...defaultCollapsed },
        }),
    }),
    {
      name: "ai-film-studio:workspace",
      version: 1,
      partialize: ({ sizes, collapsed }): SavedLayout => ({ sizes, collapsed }),
      merge: (saved, current) => ({ ...current, ...readSavedLayout(saved) }),
    },
  ),
);
