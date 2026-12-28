import { useLayoutEffect } from "react";
import { useTheme } from "../store/useThemeStore";

/** Puts the chosen theme on the page and follows system changes. */
export function useApplyTheme() {
  const theme = useTheme((state) => state.theme);

  useLayoutEffect(() => {
    const systemLight = window.matchMedia("(prefers-color-scheme: light)");

    function apply() {
      const system = systemLight.matches ? "light" : "dark";
      document.documentElement.dataset.theme =
        theme === "system" ? system : theme;
    }

    apply();
    if (theme !== "system") return;

    systemLight.addEventListener("change", apply);
    return () => systemLight.removeEventListener("change", apply);
  }, [theme]);
}
