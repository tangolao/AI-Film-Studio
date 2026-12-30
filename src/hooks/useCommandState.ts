import { useSyncExternalStore } from "react";
import { getCommand } from "../commands/commands";
import type { CommandId } from "../commands/types";
import { useLayout } from "../store/useLayoutStore";
import { useEditor } from "../store/useEditorStore";
import { useHistory } from "../store/useHistoryStore";
import { usePlayback } from "../store/usePlaybackStore";
import { useProject } from "../store/useProjectStore";
import { useScene } from "../store/useSceneStore";
import { useSequenceView } from "../store/useSequenceView";
import { useTheme } from "../store/useThemeStore";
import { useTimeline } from "../store/useTimelineStore";
import { useUi } from "../store/useUiStore";

const stores = [
  useEditor,
  useHistory,
  useLayout,
  usePlayback,
  useProject,
  useScene,
  useSequenceView,
  useTheme,
  useTimeline,
  useUi,
];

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
