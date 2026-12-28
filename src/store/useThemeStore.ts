import { create } from "zustand";
import { persist } from "zustand/middleware";

export const themes = ["light", "dark", "system"] as const;
export type Theme = (typeof themes)[number];

type ThemeStore = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

function isTheme(value: unknown): value is Theme {
  return themes.some((theme) => theme === value);
}

// index.html reads the same storage key before the first paint.
export const useTheme = create<ThemeStore>()(
  persist(
    (set) => ({
      theme: "dark",
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: "ai-film-studio:theme",
      version: 1,
      partialize: ({ theme }) => ({ theme }),
      merge: (saved, current) => {
        const theme = (saved as { theme?: unknown } | undefined)?.theme;
        return isTheme(theme) ? { ...current, theme } : current;
      },
    },
  ),
);
