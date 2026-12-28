import { Play } from "lucide-react";
import { goToShot } from "../utils/playback";
import type { MenuEntry } from "./types";

export const viewportMenu: MenuEntry[] = [
  "tool.translate",
  "tool.rotate",
  "tool.scale",
  "separator",
  "object.reset",
  "object.deselect",
  "separator",
  "camera.reset",
  "view.fullscreen",
  "file.exportImage",
];

export const themeMenu: MenuEntry[] = [
  "theme.light",
  "theme.dark",
  "theme.system",
];

export const panelMenu: MenuEntry[] = [
  "panel.scene",
  "panel.timeline",
  "panel.inspector",
  "separator",
  "layout.reset",
];

export const timelineMenu: MenuEntry[] = [
  "playback.toggle",
  "playback.start",
  "playback.previousShot",
  "playback.nextShot",
  "separator",
  "panel.timeline",
  "layout.reset",
];

/** Holds the toolbar actions that do not fit on a small screen. */
export const mainMenu: MenuEntry[] = [
  "tool.translate",
  "tool.rotate",
  "tool.scale",
  "camera.reset",
  "separator",
  ...panelMenu,
  "separator",
  ...themeMenu,
  "separator",
  "help.shortcuts",
];

export function shotMenu(index: number): MenuEntry[] {
  return [
    `shot.${index + 1}`,
    { label: "Play from here", Icon: Play, run: () => goToShot(index, true) },
    "separator",
    "camera.reset",
  ];
}
