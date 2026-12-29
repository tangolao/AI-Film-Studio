import {
  Clapperboard,
  Copy,
  File,
  Grid3x3,
  Pencil,
  Play,
  Plus,
  Ruler,
  Trash2,
} from "lucide-react";
import { addShot, deleteShot, duplicateShot } from "../cinema/actions";
import { guides, useEditor, type SnapSettings } from "../store/useEditorStore";
import { currentShots } from "../store/useTimelineStore";
import { useUi } from "../store/useUiStore";
import { goToShot } from "../utils/playback";
import type { MenuAction, MenuEntry } from "./types";

export const objectMenu: MenuEntry[] = [
  "object.rename",
  "object.duplicate",
  "object.delete",
  "separator",
  "object.group",
  "object.parent",
  "object.unparent",
  "separator",
  "object.visible",
  "object.locked",
  "separator",
  "camera.focus",
  "cinema.lookAt",
  "cinema.focusOn",
  "object.reset",
];

const displayMenu: MenuEntry[] = [
  "view.grid",
  "view.axes",
  "view.lights",
  "view.cameras",
  "view.environment",
];

export const viewportMenu: MenuEntry[] = [
  "add.menu",
  "add.camera",
  "assets.show",
  "object.selectAll",
  "separator",
  "camera.frameAll",
  "camera.reset",
  "separator",
  ...displayMenu,
  "separator",
  "view.fullscreen",
  "file.exportImage",
];

export const guideMenu: MenuEntry[] = [
  "cinema.guides",
  "separator",
  ...guides.map((guide) => `cinema.guide.${guide}` as const),
];

export const cameraMenu: MenuEntry[] = [
  "cinema.film",
  "cinema.through",
  "cinema.lock",
  "cinema.preview",
  "separator",
  "camera.perspective",
  "camera.front",
  "camera.back",
  "camera.left",
  "camera.right",
  "camera.top",
  "separator",
  "camera.focus",
  "camera.frameAll",
  "camera.reset",
  "separator",
  ...displayMenu,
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

export const outlinerMenu: MenuEntry[] = [
  "add.menu",
  "object.selectAll",
  "separator",
  ...panelMenu,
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

export const fileMenu: MenuEntry[] = [
  "file.new",
  "file.open",
  "file.recent",
  "separator",
  "file.save",
  "file.saveAs",
  "file.rename",
  "separator",
  "file.import",
  "file.exportPackage",
  "file.export",
  "separator",
  "assets.import",
  "assets.starter",
  "assets.starterMaterials",
  "assets.newMaterial",
  "lighting.save",
  "separator",
  "file.exportImage",
];

export const editMenu: MenuEntry[] = [
  "edit.undo",
  "edit.redo",
  "separator",
  "object.duplicate",
  "object.delete",
  "separator",
  "object.selectAll",
  "object.deselect",
];

/** A menu item that opens another menu in the same corner. */
function subMenu(
  label: string,
  Icon: MenuAction["Icon"],
  entries: MenuEntry[],
): MenuAction {
  return {
    label,
    Icon,
    run: () => useUi.getState().openMenu({ label, entries, x: 16, y: 62 }),
  };
}

/** Holds the toolbar actions that do not fit on a small screen. */
export const mainMenu: MenuEntry[] = [
  subMenu("File", File, fileMenu),
  subMenu("Edit", Pencil, editMenu),
  "separator",
  "add.menu",
  "tool.select",
  "tool.translate",
  "tool.rotate",
  "tool.scale",
  "tool.localSpace",
  "tool.snap",
  "separator",
  ...panelMenu,
  "separator",
  ...themeMenu,
  "separator",
  "help.shortcuts",
];

export function shotMenu(index: number): MenuEntry[] {
  const { id, name } = currentShots()[index];
  const isOnly = currentShots().length === 1;
  return [
    {
      label: `Go to ${name}`,
      Icon: Clapperboard,
      run: () => goToShot(index),
    },
    { label: "Play from here", Icon: Play, run: () => goToShot(index, true) },
    "separator",
    { label: "New shot after", Icon: Plus, run: () => addShot(index) },
    { label: "Duplicate shot", Icon: Copy, run: () => duplicateShot(id) },
    {
      label: "Delete shot",
      Icon: Trash2,
      run: () => deleteShot(id),
      isDisabled: () => isOnly,
    },
    "separator",
    "camera.reset",
  ];
}

function snapChoice<Key extends keyof SnapSettings>(
  label: string,
  key: Key,
  value: SnapSettings[Key],
  Icon = Ruler,
): MenuAction {
  return {
    label,
    Icon,
    isChoice: true,
    isActive: () => useEditor.getState().snap[key] === value,
    run: () => {
      const { snap, update } = useEditor.getState();
      update({ snap: { ...snap, enabled: true, [key]: value } });
    },
  };
}

export const snapMenu: MenuEntry[] = [
  "tool.snap",
  "separator",
  snapChoice("Move in steps", "target", "step"),
  snapChoice("Move to the world grid", "target", "grid", Grid3x3),
  "separator",
  ...[0.1, 0.25, 0.5, 1].map((value) =>
    snapChoice(`Distance ${value}`, "distance", value),
  ),
  "separator",
  ...[5, 15, 45].map((value) => snapChoice(`Angle ${value}°`, "angle", value)),
  "separator",
  ...[0.1, 0.25, 0.5].map((value) =>
    snapChoice(`Scale ${value}`, "scale", value),
  ),
];
