import { useSyncExternalStore } from "react";
import { getCommand } from "../commands/commands";
import type { CommandId } from "../commands/types";
import { useLayout } from "../store/useLayoutStore";
import { useStudio } from "../store/useStudioStore";
import { useTheme } from "../store/useThemeStore";
import { useUi } from "../store/useUiStore";

const stores = [useLayout, useStudio, useTheme, useUi];

function subscribe(onChange: () => void) {
  const stops = stores.map((store) => store.subscribe(onChange));
  return () => stops.forEach((stop) => stop());
}

/** Renders again only when the active or disabled value really changes. */
export function useCommandState(id: CommandId) {
  const command = getCommand(id);
  const active = useSyncExternalStore(subscribe, () => command.isActive?.());
  const disabled = useSyncExternalStore(
    subscribe,
    () => command.isDisabled?.() ?? false,
  );
  return { command, active, disabled };
}
