import type { LucideIcon } from "lucide-react";

export type Shortcut = { key: string; shift?: boolean };

export type CommandGroup = "Object" | "Playback" | "View" | "File" | "Theme";

export type Command = {
  label: string;
  group: CommandGroup;
  Icon: LucideIcon;
  run: () => void;
  shortcuts?: Shortcut[];
  /** Holding the key runs the command again. */
  repeats?: boolean;
  /** Commands with this function show an on or off state. */
  isActive?: () => boolean;
  isDisabled?: () => boolean;
  /** Only one command in a set can be active. */
  isChoice?: boolean;
};

export type StaticCommandId =
  | "tool.translate"
  | "tool.rotate"
  | "tool.scale"
  | "object.deselect"
  | "object.reset"
  | "playback.toggle"
  | "playback.start"
  | "playback.previousShot"
  | "playback.nextShot"
  | "playback.stepBack"
  | "playback.stepForward"
  | "camera.reset"
  | "view.fullscreen"
  | "view.exitFullscreen"
  | "panel.scene"
  | "panel.timeline"
  | "panel.inspector"
  | "layout.reset"
  | "file.exportImage"
  | "help.shortcuts"
  | "theme.light"
  | "theme.dark"
  | "theme.system";

export type CommandId = StaticCommandId | `shot.${number}`;

/** A menu item that is not in the command list, such as "Play from here". */
export type MenuAction = Pick<Command, "label" | "Icon" | "run">;

export type MenuEntry = CommandId | "separator" | MenuAction;
