import {
  ChevronFirst,
  Clapperboard,
  Image,
  Keyboard,
  LayoutDashboard,
  Maximize,
  Minimize,
  Monitor,
  Moon,
  Move,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Play,
  Rotate3d,
  Scaling,
  SkipBack,
  SkipForward,
  SquareDashedMousePointer,
  StepBack,
  StepForward,
  Sun,
  Undo2,
  Video,
} from "lucide-react";
import { useLayout } from "../store/useLayoutStore";
import { initialPose, useStudio, type Mode } from "../store/useStudioStore";
import { useTheme, type Theme } from "../store/useThemeStore";
import { useUi } from "../store/useUiStore";
import { shotAt, shots } from "../types/studio";
import { exportImage } from "../utils/exportImage";
import { exitFullscreen, toggleFullscreen } from "../utils/fullscreen";
import {
  goToNextShot,
  goToPreviousShot,
  goToShot,
  goToStart,
  stepTime,
  togglePlayback,
} from "../utils/playback";
import type { PanelId } from "../utils/workspaceLayout";
import type { Command, CommandId, StaticCommandId } from "./types";

function toolState(mode: Mode) {
  return {
    run: () =>
      useStudio.getState().update({ mode, selected: true, playing: false }),
    isActive: () => {
      const state = useStudio.getState();
      return state.selected && state.mode === mode;
    },
  };
}

function panelState(panel: PanelId) {
  return {
    run: () => useLayout.getState().toggle(panel),
    isActive: () => !useLayout.getState().collapsed[panel],
  };
}

function themeState(theme: Theme) {
  return {
    run: () => useTheme.getState().setTheme(theme),
    isActive: () => useTheme.getState().theme === theme,
    isChoice: true,
  };
}

/**
 * Every action in the studio is described once here. The toolbar, tooltips,
 * menus, keyboard shortcuts, and shortcuts dialog all read this list.
 */
const staticCommands: Record<StaticCommandId, Command> = {
  "tool.translate": {
    label: "Move",
    group: "Object",
    Icon: Move,
    shortcuts: [{ key: "W" }],
    ...toolState("translate"),
  },
  "tool.rotate": {
    label: "Rotate",
    group: "Object",
    Icon: Rotate3d,
    shortcuts: [{ key: "E" }],
    ...toolState("rotate"),
  },
  "tool.scale": {
    label: "Scale",
    group: "Object",
    Icon: Scaling,
    shortcuts: [{ key: "R" }],
    ...toolState("scale"),
  },
  "object.deselect": {
    label: "Deselect",
    group: "Object",
    Icon: SquareDashedMousePointer,
    shortcuts: [{ key: "Escape" }],
    run: () => useStudio.getState().update({ selected: false }),
    isDisabled: () => !useStudio.getState().selected,
  },
  "object.reset": {
    label: "Reset object",
    group: "Object",
    Icon: Undo2,
    run: () => useStudio.getState().update({ pose: initialPose }),
    isDisabled: () => useStudio.getState().pose === initialPose,
  },
  "playback.toggle": {
    label: "Play or pause",
    group: "Playback",
    Icon: Play,
    shortcuts: [{ key: " " }],
    run: togglePlayback,
  },
  "playback.start": {
    label: "Go to start",
    group: "Playback",
    Icon: ChevronFirst,
    shortcuts: [{ key: "Home" }],
    run: goToStart,
  },
  "playback.previousShot": {
    label: "Previous shot",
    group: "Playback",
    Icon: SkipBack,
    shortcuts: [{ key: "ArrowUp" }],
    run: goToPreviousShot,
  },
  "playback.nextShot": {
    label: "Next shot",
    group: "Playback",
    Icon: SkipForward,
    shortcuts: [{ key: "ArrowDown" }],
    run: goToNextShot,
    isDisabled: () => shotAt(useStudio.getState().time) === shots.length - 1,
  },
  "playback.stepBack": {
    label: "Back 0.1 seconds",
    group: "Playback",
    Icon: StepBack,
    shortcuts: [{ key: "ArrowLeft" }],
    repeats: true,
    run: () => stepTime(-1),
  },
  "playback.stepForward": {
    label: "Forward 0.1 seconds",
    group: "Playback",
    Icon: StepForward,
    shortcuts: [{ key: "ArrowRight" }],
    repeats: true,
    run: () => stepTime(1),
  },
  "camera.reset": {
    label: "Reset camera",
    group: "View",
    Icon: Video,
    shortcuts: [{ key: "C" }],
    run: () => useStudio.getState().update({ reset: Date.now() }),
  },
  "view.fullscreen": {
    label: "Fullscreen viewport",
    group: "View",
    Icon: Maximize,
    shortcuts: [{ key: "F" }],
    run: toggleFullscreen,
    isActive: () => useUi.getState().fullscreen,
  },
  "view.exitFullscreen": {
    label: "Exit fullscreen",
    group: "View",
    Icon: Minimize,
    // Escape deselects the object first, then leaves fullscreen.
    shortcuts: [{ key: "Escape" }],
    run: exitFullscreen,
    isDisabled: () => !useUi.getState().fullscreen,
  },
  "panel.scene": {
    label: "Sequence panel",
    group: "View",
    Icon: PanelLeft,
    shortcuts: [{ key: "S" }],
    ...panelState("scene"),
  },
  "panel.timeline": {
    label: "Timeline panel",
    group: "View",
    Icon: PanelBottom,
    shortcuts: [{ key: "T" }],
    ...panelState("timeline"),
  },
  "panel.inspector": {
    label: "Inspector panel",
    group: "View",
    Icon: PanelRight,
    shortcuts: [{ key: "I" }],
    ...panelState("inspector"),
  },
  "layout.reset": {
    label: "Reset layout",
    group: "View",
    Icon: LayoutDashboard,
    run: () => useLayout.getState().resetLayout(),
  },
  "file.exportImage": {
    label: "Export PNG",
    group: "File",
    Icon: Image,
    shortcuts: [{ key: "E", shift: true }],
    run: () => void exportImage(),
  },
  "help.shortcuts": {
    label: "Keyboard shortcuts",
    group: "File",
    Icon: Keyboard,
    shortcuts: [{ key: "?" }, { key: "H" }],
    run: () => useUi.getState().setShortcutsOpen(true),
  },
  "theme.light": {
    label: "Light theme",
    group: "Theme",
    Icon: Sun,
    ...themeState("light"),
  },
  "theme.dark": {
    label: "Dark theme",
    group: "Theme",
    Icon: Moon,
    ...themeState("dark"),
  },
  "theme.system": {
    label: "Match system",
    group: "Theme",
    Icon: Monitor,
    ...themeState("system"),
  },
};

const shotCommands = shots.map((shot, index): [CommandId, Command] => [
  `shot.${index + 1}`,
  {
    label: `Go to ${shot.name}`,
    group: "Playback",
    Icon: Clapperboard,
    // Only the number keys 1 to 9 can be shortcuts.
    shortcuts: index < 9 ? [{ key: String(index + 1) }] : undefined,
    run: () => goToShot(index),
  },
]);

export const commands = new Map<CommandId, Command>([
  ...(Object.entries(staticCommands) as [StaticCommandId, Command][]),
  ...shotCommands,
]);

export function getCommand(id: CommandId): Command {
  const command = commands.get(id);
  if (!command) throw new Error(`Unknown command: ${id}`);
  return command;
}

export function runCommand(id: CommandId) {
  const command = getCommand(id);
  if (!command.isDisabled?.()) command.run();
}
