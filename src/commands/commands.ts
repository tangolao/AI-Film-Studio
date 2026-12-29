import {
  Axis3d,
  Box,
  ChevronFirst,
  Circle,
  CircleDot,
  Clapperboard,
  Cone,
  Copy,
  CornerLeftUp,
  Cylinder,
  Eye,
  FileDown,
  FilePlus,
  FileUp,
  Focus,
  Folder,
  FolderOpen,
  Globe,
  Grid3x3,
  Group,
  History,
  Image,
  Keyboard,
  LayoutDashboard,
  Link2,
  ListChecks,
  Lock,
  Magnet,
  Maximize,
  Minimize,
  Monitor,
  Moon,
  MountainSnow,
  MousePointer2,
  Move,
  Package,
  PackagePlus,
  Palette,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pencil,
  Play,
  Plus,
  Redo2,
  Rotate3d,
  RotateCcw,
  Save,
  SaveAll,
  Scaling,
  Scan,
  SkipBack,
  SkipForward,
  Square,
  SquareDashed,
  SquareDashedMousePointer,
  StepBack,
  StepForward,
  Sun,
  Torus,
  Trash2,
  Undo2,
  Upload,
  Video,
  type LucideIcon,
} from "lucide-react";
import {
  addStarterAssets,
  addStarterMaterials,
  chooseModels,
  createNewMaterial,
  showLibrary,
} from "../assets/assetActions";
import { canRedo, canUndo, redo, undo } from "../history/history";
import {
  askRename,
  askSaveAs,
  chooseProjectFile,
  exportPackage,
  exportProject,
} from "../project/files";
import {
  renameProject,
  saveProject,
  saveProjectAs,
} from "../project/session";
import {
  activeId,
  activeObject,
  addGroup,
  addPrimitive,
  canEditSelection,
  canParentToActive,
  canUnparent,
  deleteSelection,
  duplicateSelection,
  groupSelection,
  parentToActive,
  resetTransforms,
  select,
  selectAll,
  selectedIds,
  startRename,
  toggleSelectionLocked,
  toggleSelectionVisible,
  unparentSelection,
} from "../scene/actions";
import { isLocked, isVisible } from "../scene/hierarchy";
import { viewportRuntime } from "../scene/runtime";
import { primitiveKinds, type PrimitiveKind } from "../scene/types";
import { useLayout } from "../store/useLayoutStore";
import {
  orthographicViews,
  useEditor,
  type OrthographicView,
  type Tool,
  type View,
} from "../store/useEditorStore";
import { usePlayback } from "../store/usePlaybackStore";
import { useProject } from "../store/useProjectStore";
import { useScene } from "../store/useSceneStore";
import { useTheme, type Theme } from "../store/useThemeStore";
import { currentShotIndex, useTimeline } from "../store/useTimelineStore";
import { useUi } from "../store/useUiStore";
import { exportImage } from "../utils/exportImage";
import { exitFullscreen, toggleFullscreen } from "../utils/fullscreen";
import {
  goToNextShot,
  goToPreviousShot,
  goToShot,
  goToStart,
  resetCamera,
  stepTime,
  togglePlayback,
} from "../utils/playback";
import type { PanelId } from "../utils/workspaceLayout";
import { openAddMenu } from "./addMenu";
import { openRecentMenu } from "./recentMenu";
import type {
  Command,
  CommandId,
  Shortcut,
  StaticCommandId,
} from "./types";

const hasNoSelection = () => selectedIds().length === 0;
const cannotEdit = () => !canEditSelection();

function capitalize(text: string) {
  return text[0].toUpperCase() + text.slice(1);
}

function toolCommand(
  tool: Tool,
  label: string,
  Icon: LucideIcon,
  key: string,
): Command {
  return {
    label,
    group: "Tools",
    Icon,
    shortcuts: [{ key }],
    run: () => {
      useEditor.getState().update({ tool });
      // The gizmo is hidden during playback.
      usePlayback.getState().update({ playing: false });
    },
    isActive: () => useEditor.getState().tool === tool,
    isChoice: true,
  };
}

const primitiveIcons: Record<PrimitiveKind, LucideIcon> = {
  cube: Box,
  sphere: Circle,
  cylinder: Cylinder,
  cone: Cone,
  plane: Square,
  torus: Torus,
};

function addCommand(kind: PrimitiveKind): Command {
  return {
    label: capitalize(kind),
    group: "Add",
    Icon: primitiveIcons[kind],
    run: () => addPrimitive(kind),
  };
}

const addCommands = Object.fromEntries(
  primitiveKinds.map((kind) => [`add.${kind}`, addCommand(kind)]),
) as Record<`add.${PrimitiveKind}`, Command>;

function cameraCommand(
  view: View,
  label: string,
  shortcut: Shortcut,
): Command {
  return {
    label,
    group: "Camera",
    Icon: view === "perspective" ? Video : SquareDashed,
    shortcuts: [shortcut],
    run: () => useEditor.getState().update({ view }),
    isActive: () => useEditor.getState().view === view,
    isChoice: true,
  };
}

const viewCommands = Object.fromEntries(
  orthographicViews.map((view, index) => [
    `camera.${view}`,
    cameraCommand(view, `${capitalize(view)} view`, {
      key: String(index + 1),
      shift: true,
    }),
  ]),
) as Record<`camera.${OrthographicView}`, Command>;

function displayCommand(
  setting: "showGrid" | "showAxes" | "showEnvironment",
  label: string,
  Icon: LucideIcon,
  shortcuts?: Shortcut[],
): Command {
  return {
    label,
    group: "View",
    Icon,
    shortcuts,
    run: () => {
      const editor = useEditor.getState();
      editor.update({ [setting]: !editor[setting] });
    },
    isActive: () => useEditor.getState()[setting],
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
  "tool.select": toolCommand("select", "Select", MousePointer2, "Q"),
  "tool.translate": toolCommand("translate", "Move", Move, "W"),
  "tool.rotate": toolCommand("rotate", "Rotate", Rotate3d, "E"),
  "tool.scale": toolCommand("scale", "Scale", Scaling, "R"),
  "tool.localSpace": {
    label: "Local axes",
    group: "Tools",
    Icon: Globe,
    shortcuts: [{ key: "L" }],
    run: () => {
      const { space, update } = useEditor.getState();
      update({ space: space === "local" ? "world" : "local" });
    },
    isActive: () => useEditor.getState().space === "local",
  },
  "tool.snap": {
    label: "Snapping",
    group: "Tools",
    Icon: Magnet,
    shortcuts: [{ key: "M" }],
    run: () => {
      const { snap, update } = useEditor.getState();
      update({ snap: { ...snap, enabled: !snap.enabled } });
    },
    isActive: () => useEditor.getState().snap.enabled,
  },
  ...addCommands,
  "add.group": {
    label: "Empty group",
    group: "Add",
    Icon: Folder,
    run: addGroup,
  },
  "add.menu": {
    label: "Add object",
    group: "Object",
    Icon: Plus,
    shortcuts: [{ key: "A", shift: true }],
    run: () => openAddMenu(),
  },
  "assets.import": {
    label: "Import models and textures",
    group: "Add",
    Icon: Upload,
    shortcuts: [{ key: "I", shift: true }],
    run: chooseModels,
  },
  "assets.show": {
    label: "Asset library",
    group: "Add",
    Icon: Package,
    run: showLibrary,
  },
  "assets.starter": {
    label: "Add starter models",
    group: "Add",
    Icon: PackagePlus,
    run: addStarterAssets,
  },
  "assets.starterMaterials": {
    label: "Add starter materials",
    group: "Add",
    Icon: Palette,
    run: addStarterMaterials,
  },
  "assets.newMaterial": {
    label: "New material",
    group: "Add",
    Icon: CircleDot,
    run: createNewMaterial,
  },
  "object.rename": {
    label: "Rename",
    group: "Object",
    Icon: Pencil,
    shortcuts: [{ key: "F2" }],
    run: () => startRename(),
    isDisabled: () => {
      const id = activeId();
      return !id || isLocked(useScene.getState(), id);
    },
  },
  "object.duplicate": {
    label: "Duplicate",
    group: "Object",
    Icon: Copy,
    shortcuts: [
      { key: "D", mod: true },
      { key: "D", shift: true },
    ],
    run: duplicateSelection,
    isDisabled: hasNoSelection,
  },
  "object.delete": {
    label: "Delete",
    group: "Object",
    Icon: Trash2,
    shortcuts: [{ key: "Delete" }, { key: "Backspace" }],
    run: deleteSelection,
    isDisabled: cannotEdit,
  },
  "object.group": {
    label: "Group",
    group: "Object",
    Icon: Group,
    shortcuts: [{ key: "G", shift: true }],
    run: groupSelection,
    isDisabled: cannotEdit,
  },
  "object.parent": {
    label: "Move into last selected",
    group: "Object",
    Icon: Link2,
    shortcuts: [{ key: "P", shift: true }],
    run: parentToActive,
    isDisabled: () => !canParentToActive(),
  },
  "object.unparent": {
    label: "Move to top level",
    group: "Object",
    Icon: CornerLeftUp,
    shortcuts: [{ key: "U" }],
    run: unparentSelection,
    isDisabled: () => !canUnparent(),
  },
  "object.visible": {
    label: "Visible",
    group: "Object",
    Icon: Eye,
    shortcuts: [{ key: "V" }],
    run: toggleSelectionVisible,
    isActive: () => activeObject()?.visible ?? false,
    isDisabled: hasNoSelection,
  },
  "object.locked": {
    label: "Locked",
    group: "Object",
    Icon: Lock,
    shortcuts: [{ key: "K" }],
    run: toggleSelectionLocked,
    isActive: () => activeObject()?.locked ?? false,
    isDisabled: hasNoSelection,
  },
  "object.reset": {
    label: "Reset transform",
    group: "Object",
    Icon: RotateCcw,
    run: () => resetTransforms(),
    isDisabled: cannotEdit,
  },
  "object.selectAll": {
    label: "Select all",
    group: "Object",
    Icon: ListChecks,
    shortcuts: [{ key: "A" }],
    run: selectAll,
  },
  "object.deselect": {
    label: "Deselect",
    group: "Object",
    Icon: SquareDashedMousePointer,
    shortcuts: [{ key: "Escape" }],
    run: () => select([]),
    isDisabled: hasNoSelection,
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
    isDisabled: () =>
      currentShotIndex(usePlayback.getState().time) ===
      useTimeline.getState().shots.length - 1,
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
  "camera.focus": {
    label: "Focus on selection",
    group: "Camera",
    Icon: Focus,
    shortcuts: [{ key: "." }],
    run: () => viewportRuntime.api?.frame(selectedIds()),
    isDisabled: hasNoSelection,
  },
  "camera.frameAll": {
    label: "Show all objects",
    group: "Camera",
    Icon: Scan,
    shortcuts: [{ key: "," }],
    run: () => {
      const scene = useScene.getState();
      viewportRuntime.api?.frame(
        Object.keys(scene.objects).filter((id) => isVisible(scene, id)),
      );
    },
  },
  "camera.reset": {
    label: "Reset camera",
    group: "Camera",
    Icon: Clapperboard,
    shortcuts: [{ key: "C" }],
    run: resetCamera,
  },
  "camera.perspective": cameraCommand("perspective", "Perspective", {
    key: "P",
  }),
  ...viewCommands,
  "view.grid": displayCommand("showGrid", "Grid", Grid3x3, [{ key: "G" }]),
  "view.axes": displayCommand("showAxes", "World axes", Axis3d),
  "view.environment": displayCommand(
    "showEnvironment",
    "River scenery",
    MountainSnow,
  ),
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
    label: "Scene panel",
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
  "edit.undo": {
    label: "Undo",
    group: "Edit",
    Icon: Undo2,
    shortcuts: [{ key: "Z", mod: true }],
    run: undo,
    repeats: true,
    isDisabled: () => !canUndo(),
  },
  "edit.redo": {
    label: "Redo",
    group: "Edit",
    Icon: Redo2,
    shortcuts: [
      { key: "Z", mod: true, shift: true },
      { key: "Y", mod: true },
    ],
    run: redo,
    repeats: true,
    isDisabled: () => !canRedo(),
  },
  "file.new": {
    label: "New project",
    group: "File",
    Icon: FilePlus,
    shortcuts: [{ key: "N", shift: true }],
    run: () => useUi.getState().setProjectDialog("new"),
  },
  "file.open": {
    label: "Open project",
    group: "File",
    Icon: FolderOpen,
    shortcuts: [{ key: "O", mod: true }],
    run: () => useUi.getState().setProjectDialog("browser"),
  },
  "file.recent": {
    label: "Recent projects",
    group: "File",
    Icon: History,
    run: openRecentMenu,
    isDisabled: () => useProject.getState().projects.length === 0,
  },
  "file.save": {
    label: "Save",
    group: "File",
    Icon: Save,
    shortcuts: [{ key: "S", mod: true }],
    run: () => void saveProject(),
  },
  "file.saveAs": {
    label: "Save as",
    group: "File",
    Icon: SaveAll,
    shortcuts: [{ key: "S", mod: true, shift: true }],
    run: async () => {
      const name = await askSaveAs();
      if (name) await saveProjectAs(name);
    },
  },
  "file.rename": {
    label: "Rename project",
    group: "File",
    Icon: Pencil,
    run: async () => {
      const name = await askRename();
      if (name) await renameProject(useProject.getState().id, name);
    },
  },
  "file.import": {
    label: "Import project",
    group: "File",
    Icon: FileUp,
    run: chooseProjectFile,
  },
  "file.export": {
    label: "Export project as JSON",
    group: "File",
    Icon: FileDown,
    run: exportProject,
  },
  "file.exportPackage": {
    label: "Export project package",
    group: "File",
    Icon: Package,
    run: exportPackage,
  },
  "file.exportImage": {
    label: "Export PNG image",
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

/** Only the number keys 1 to 9 can go to a shot. */
const shotCommands = Array.from({ length: 9 }, (_, index) => {
  const shot = () => useTimeline.getState().shots[index];
  const command: Command = {
    // The shots belong to the project, so the name can change.
    get label() {
      return `Go to ${shot()?.name ?? "shot"}`;
    },
    group: "Playback",
    Icon: Clapperboard,
    shortcuts: [{ key: String(index + 1) }],
    run: () => goToShot(index),
    isHidden: () => !shot(),
  };
  return [`shot.${index + 1}`, command] as [CommandId, Command];
});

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
  if (!command.isDisabled?.()) void command.run();
}
