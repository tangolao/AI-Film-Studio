import type { LucideIcon } from "lucide-react";
import type { PrimitiveKind } from "../scene/types";
import type { OrthographicView, Tool } from "../store/useEditorStore";

export type Shortcut = {
  key: string;
  shift?: boolean;
  /** The Command key on a Mac and the Ctrl key on other systems. */
  mod?: boolean;
};

export type CommandGroup =
  | "Playback"
  | "Tools"
  | "Object"
  | "Add"
  | "Camera"
  | "View"
  | "Edit"
  | "File"
  | "Theme";

export type Command = {
  label: string;
  group: CommandGroup;
  Icon: LucideIcon;
  run: () => void | Promise<void>;
  shortcuts?: Shortcut[];
  /** Holding the key runs the command again. */
  repeats?: boolean;
  /** Commands with this function show an on or off state. */
  isActive?: () => boolean;
  isDisabled?: () => boolean;
  /** Only one command in a set can be active. */
  isChoice?: boolean;
  /** Hides commands that do not fit the open project. */
  isHidden?: () => boolean;
};

export type StaticCommandId =
  | `tool.${Tool}`
  | "tool.localSpace"
  | "tool.snap"
  | `add.${PrimitiveKind}`
  | "add.group"
  | "add.menu"
  | "assets.import"
  | "assets.starter"
  | "assets.starterMaterials"
  | "assets.newMaterial"
  | "assets.show"
  | "object.rename"
  | "object.duplicate"
  | "object.delete"
  | "object.group"
  | "object.parent"
  | "object.unparent"
  | "object.visible"
  | "object.locked"
  | "object.reset"
  | "object.selectAll"
  | "object.deselect"
  | "playback.toggle"
  | "playback.start"
  | "playback.previousShot"
  | "playback.nextShot"
  | "playback.stepBack"
  | "playback.stepForward"
  | "camera.focus"
  | "camera.frameAll"
  | "camera.reset"
  | "camera.perspective"
  | `camera.${OrthographicView}`
  | "view.grid"
  | "view.axes"
  | "view.environment"
  | "view.fullscreen"
  | "view.exitFullscreen"
  | "panel.scene"
  | "panel.timeline"
  | "panel.inspector"
  | "layout.reset"
  | "edit.undo"
  | "edit.redo"
  | "file.new"
  | "file.open"
  | "file.recent"
  | "file.save"
  | "file.saveAs"
  | "file.rename"
  | "file.import"
  | "file.export"
  | "file.exportPackage"
  | "file.exportImage"
  | "help.shortcuts"
  | "theme.light"
  | "theme.dark"
  | "theme.system";

export type CommandId = StaticCommandId | `shot.${number}`;

/** A menu item that is not in the command list, such as "Play from here". */
export type MenuAction = Pick<
  Command,
  "label" | "Icon" | "run" | "isActive" | "isDisabled" | "isChoice"
>;

export type MenuEntry = CommandId | "separator" | MenuAction;
