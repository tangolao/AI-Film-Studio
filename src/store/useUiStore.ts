import { create } from "zustand";
import type { MenuEntry } from "../commands/types";

export type OpenMenu = {
  label: string;
  x: number;
  y: number;
  entries: MenuEntry[];
};

export type Question = {
  title: string;
  text: string;
  actions: {
    id: string;
    label: string;
    isPrimary?: boolean;
    isDanger?: boolean;
  }[];
  /** Asks for a text, such as a project name. */
  input?: { label: string; value: string };
  cancelLabel?: string;
};

export type Answer = { action: string; text: string };

export type ProjectDialog = "browser" | "new";

type UiStore = {
  menu: OpenMenu | null;
  shortcutsOpen: boolean;
  /** The dialog with lighting presets. */
  lightingOpen: boolean;
  projectDialog: ProjectDialog | null;
  question: { content: Question; answer: (value: Answer | null) => void } | null;
  fullscreen: boolean;
  message: { id: number; text: string } | null;
  openMenu: (menu: OpenMenu) => void;
  closeMenu: () => void;
  setShortcutsOpen: (open: boolean) => void;
  setLightingOpen: (open: boolean) => void;
  setProjectDialog: (dialog: ProjectDialog | null) => void;
  /** Shows a question. The result is null when the user cancels. */
  ask: (content: Question) => Promise<Answer | null>;
  setFullscreen: (fullscreen: boolean) => void;
  notify: (text: string) => void;
  clearMessage: () => void;
};

// Short-lived interface state. Nothing here is saved.
export const useUi = create<UiStore>((set, get) => ({
  menu: null,
  shortcutsOpen: false,
  lightingOpen: false,
  projectDialog: null,
  question: null,
  fullscreen: false,
  message: null,
  openMenu: (menu) => set({ menu }),
  closeMenu: () => set({ menu: null }),
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  setLightingOpen: (lightingOpen) => set({ lightingOpen }),
  setProjectDialog: (projectDialog) => set({ projectDialog }),
  ask: (content) =>
    new Promise((resolve) => {
      // Only one question can be open. A new one cancels the old one.
      get().question?.answer(null);
      set({
        question: {
          content,
          answer: (value) => {
            set({ question: null });
            resolve(value);
          },
        },
      });
    }),
  setFullscreen: (fullscreen) => set({ fullscreen }),
  notify: (text) => set({ message: { id: Date.now(), text } }),
  clearMessage: () => set({ message: null }),
}));
