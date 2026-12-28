import { create } from "zustand";
import type { MenuEntry } from "../commands/types";

export type OpenMenu = {
  label: string;
  x: number;
  y: number;
  entries: MenuEntry[];
};

type UiStore = {
  menu: OpenMenu | null;
  shortcutsOpen: boolean;
  fullscreen: boolean;
  message: { id: number; text: string } | null;
  openMenu: (menu: OpenMenu) => void;
  closeMenu: () => void;
  setShortcutsOpen: (open: boolean) => void;
  setFullscreen: (fullscreen: boolean) => void;
  notify: (text: string) => void;
  clearMessage: () => void;
};

// Short-lived interface state. Nothing here is saved.
export const useUi = create<UiStore>((set) => ({
  menu: null,
  shortcutsOpen: false,
  fullscreen: false,
  message: null,
  openMenu: (menu) => set({ menu }),
  closeMenu: () => set({ menu: null }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  setFullscreen: (fullscreen) => set({ fullscreen }),
  notify: (text) => set({ message: { id: Date.now(), text } }),
  clearMessage: () => set({ message: null }),
}));
