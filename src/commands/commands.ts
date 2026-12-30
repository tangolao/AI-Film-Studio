import {
  Axis3d,
  Box,
  Camera,
  ChevronFirst,
  Circle,
  CircleDot,
  Clapperboard,
  Cone,
  Copy,
  CornerLeftUp,
  Crosshair,
  Cylinder,
  Eye,
  FileDown,
  FilePlus,
  FileUp,
  Film,
  Focus,
  Folder,
  FolderOpen,
  Fullscreen,
  Globe,
  Grid2x2,
  Grid3x3,
  Group,
  History,
  Image,
  Haze,
  Keyboard,
  LampCeiling,
  LayoutDashboard,
  Lightbulb,
  Link2,
  ListChecks,
  LocateFixed,
  Lock,
  LockKeyhole,
  Magnet,
  Maximize,
  Minimize,
  Monitor,
  Moon,
  MountainSnow,
  MousePointer2,
  Move,
  Orbit,
  Package,
  PackagePlus,
  Palette,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pencil,
  PictureInPicture2,
  Play,
  Plus,
  Redo2,
  Rotate3d,
  RotateCcw,
  Save,
  SaveAll,
  Scaling,
  Scan,
  ScanEye,
  ScanSearch,
  SkipBack,
  SkipForward,
  Spotlight,
  Square,
  SquareDashed,
  SquareDashedMousePointer,
  Star,
  StepBack,
  StepForward,
  Sun,
  SunMedium,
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
import {
  addCameraFromView,
  addShot,
  alignCameraToView,
  alignViewToCamera,
  currentCameraId,
  deleteShot,
  duplicateShot,
  focusOnObject,
  lookAtObject,
  previewShot,
  selectedCameraId,
  selectedSubjects,
  setActiveCamera,
  viewedCameraId,
  viewThrough,
  viewThroughCurrent,
} from "../cinema/actions";
import { canRedo, canUndo, redo, undo } from "../history/history";
import { addLight, askSaveLighting } from "../lighting/actions";
import { lightTypes, type LightType } from "../lighting/types";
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
  guides,
  orthographicViews,
  useEditor,
  type Guide,
  type OrthographicView,
  type Tool,
  type View,
} from "../store/useEditorStore";
import { usePlayback } from "../store/usePlaybackStore";
import { useProject } from "../store/useProjectStore";
import { useScene } from "../store/useSceneStore";
import { useTheme, type Theme } from "../store/useThemeStore";
import { currentShotIndex, currentShots } from "../store/useTimelineStore";
import { useUi } from "../store/useUiStore";
import { stepFrame } from "../sequence/actions";
import { exportImage } from "../utils/exportImage";
import { exitFullscreen, toggleFullscreen } from "../utils/fullscreen";
import {
  goToNextShot,
  goToPreviousShot,
  goToShot,
  goToStart,
  resetCamera,
  togglePlayback,
} from "../utils/playback";
import type { PanelId } from "../utils/workspaceLayout";
import { openAddMenu } from "./addMenu";
import { openRecentMenu } from "./recentMenu";
import { timelineCommands } from "./timelineCommands";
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

export const lightIcons: Record<LightType, LucideIcon> = {
  directional: Sun,
  point: Lightbulb,
  spot: Spotlight,
  area: LampCeiling,
  hemisphere: Haze,
  ambient: Orbit,
};

const lightCommands = Object.fromEntries(
  lightTypes.map((type): [string, Command] => [
    `add.light.${type}`,
    {
      label: `${capitalize(type)} light`,
      group: "Add",
      Icon: lightIcons[type],
      run: () => addLight(type),
    },
  ]),
) as Record<`add.light.${LightType}`, Command>;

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
  setting: 
    | "showGrid"
    | "showAxes"
    | "showLights"
    | "showCameras"
    | "showEnvironment",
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

const hasNoCamera = () => (viewedCameraId() ?? currentCameraId()) === null;

const playheadShot = () =>
  currentShots()[currentShotIndex(usePlayback.getState().time)];

/** Uses the last selected object that is not a camera or a light. */
function pointAtSelection(action: (id: string, objectId: string) => void) {
  const id = currentCameraId();
  const objectId = selectedSubjects().at(-1);
  if (id && objectId) action(id, objectId);
}

function openFilmPanel(filmTab: "shots" | "cameras") {
  useEditor.getState().update({ filmTab });
  const layout = useLayout.getState();
  layout.setSceneTab("shots");
  if (layout.collapsed.scene) layout.toggle("scene");
}

const guideNames: Record<Guide, string> = {
  thirds: "Rule of thirds",
  cross: "Center cross",
  grid: "Grid",
  golden: "Golden ratio",
  diagonal: "Diagonals",
  action: "Action safe area",
  title: "Title safe area",
};

const guideCommands = Object.fromEntries(
  guides.map((guide): [string, Command] => [
    `cinema.guide.${guide}`,
    {
      label: guideNames[guide],
      group: "Camera",
      Icon: Grid2x2,
      run: () => {
        const { guides: shown, showGuides, update } = useEditor.getState();
        const isShown = showGuides && shown.includes(guide);
        update({
          showGuides: true,
          guides: isShown
            ? shown.filter((item) => item !== guide)
            : [...shown.filter((item) => item !== guide), guide],
        });
      },
      isActive: () => {
        const { guides: shown, showGuides } = useEditor.getState();
        return showGuides && shown.includes(guide);
      },
    },
  ]),
) as Record<`cinema.guide.${Guide}`, Command>;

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
  // Shortcuts that depend on the timeline must be found first.
  ...timelineCommands,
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
  ...lightCommands,
  "add.camera": {
    label: "Camera from view",
    group: "Add",
    Icon: Video,
    shortcuts: [{ key: "N" }],
    run: () => void addCameraFromView(),
  },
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
  "lighting.studio": {
    label: "Lighting presets",
    group: "Add",
    Icon: SunMedium,
    run: () => useUi.getState().setLightingOpen(true),
  },
  "lighting.save": {
    label: "Save lighting to the library",
    group: "Add",
    Icon: Save,
    run: askSaveLighting,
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
      currentShots().length - 1,
  },
  "playback.stepBack": {
    label: "Previous frame",
    group: "Playback",
    Icon: StepBack,
    shortcuts: [{ key: "ArrowLeft" }],
    repeats: true,
    run: () => stepFrame(-1),
  },
  "playback.stepForward": {
    label: "Next frame",
    group: "Playback",
    Icon: StepForward,
    shortcuts: [{ key: "ArrowRight" }],
    repeats: true,
    run: () => stepFrame(1),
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
  "cinema.through": {
    label: "Look through camera",
    group: "Camera",
    Icon: Eye,
    shortcuts: [{ key: "0" }],
    run: viewThroughCurrent,
    isActive: () => useEditor.getState().view === "camera",
    isDisabled: () =>
      useEditor.getState().view !== "camera" && currentCameraId() === null,
  },
  "cinema.film": {
    label: "Film view",
    group: "Camera",
    Icon: Film,
    shortcuts: [{ key: "0", shift: true }],
    run: () => viewThrough(null),
    isActive: () => {
      const { view, viewCameraId } = useEditor.getState();
      return view === "camera" && viewCameraId === null;
    },
  },
  "cinema.editor": {
    label: "Back to the editor view",
    group: "Camera",
    Icon: Undo2,
    run: () => useEditor.getState().update({ view: "perspective" }),
    isDisabled: () => useEditor.getState().view === "perspective",
  },
  "cinema.setMain": {
    label: "Make main camera",
    group: "Camera",
    Icon: Star,
    run: () => {
      const id = selectedCameraId() ?? viewedCameraId();
      if (id) setActiveCamera(id);
    },
    isDisabled: () => (selectedCameraId() ?? viewedCameraId()) === null,
  },
  "cinema.alignCamera": {
    label: "Move camera to the editor view",
    group: "Camera",
    Icon: LocateFixed,
    shortcuts: [{ key: "J" }],
    run: alignCameraToView,
    isDisabled: hasNoCamera,
  },
  "cinema.alignView": {
    label: "Move editor view to the camera",
    group: "Camera",
    Icon: Crosshair,
    shortcuts: [{ key: "J", shift: true }],
    run: alignViewToCamera,
    isDisabled: hasNoCamera,
  },
  "cinema.lock": {
    label: "Lock camera to view",
    group: "Camera",
    Icon: LockKeyhole,
    shortcuts: [{ key: "L", shift: true }],
    run: () => {
      const { cameraLock, view, update } = useEditor.getState();
      const id = viewedCameraId() ?? currentCameraId();
      if (cameraLock && view === "camera") update({ cameraLock: false });
      else if (id) {
        viewThrough(id);
        update({ cameraLock: true });
      }
    },
    isActive: () => {
      const { cameraLock, view } = useEditor.getState();
      return cameraLock && view === "camera";
    },
    isDisabled: hasNoCamera,
  },
  "cinema.preview": {
    label: "Camera preview",
    group: "Camera",
    Icon: PictureInPicture2,
    shortcuts: [{ key: "B" }],
    run: () => {
      const { preview, update } = useEditor.getState();
      update({ preview: preview ? null : "film" });
    },
    isActive: () => useEditor.getState().preview !== null,
  },
  "cinema.fullscreen": {
    label: "Fullscreen film",
    group: "Camera",
    Icon: Fullscreen,
    shortcuts: [{ key: "F", shift: true }],
    run: () => {
      const { view, update } = useEditor.getState();
      // Keep the camera that the user already looks through.
      if (view !== "camera") update({ view: "camera", viewCameraId: null });
      return toggleFullscreen();
    },
    isActive: () =>
      useUi.getState().fullscreen && useEditor.getState().view === "camera",
  },
  "cinema.guides": {
    label: "Composition guides",
    group: "Camera",
    Icon: Grid2x2,
    shortcuts: [{ key: "O" }],
    run: () => {
      const { showGuides, update } = useEditor.getState();
      update({ showGuides: !showGuides });
    },
    isActive: () => useEditor.getState().showGuides,
  },
  ...guideCommands,
  "cinema.lookAt": {
    label: "Aim camera at selection",
    group: "Camera",
    Icon: ScanEye,
    run: () => pointAtSelection(lookAtObject),
    isDisabled: () => currentCameraId() === null || selectedSubjects().length === 0,
  },
  "cinema.focusOn": {
    label: "Focus camera on selection",
    group: "Camera",
    Icon: ScanSearch,
    run: () => pointAtSelection(focusOnObject),
    isDisabled: () => currentCameraId() === null || selectedSubjects().length === 0,
  },
  "cinema.cameras": {
    label: "Cameras panel",
    group: "Camera",
    Icon: Camera,
    run: () => openFilmPanel("cameras"),
  },
  "cinema.shots": {
    label: "Shots panel",
    group: "Camera",
    Icon: Clapperboard,
    run: () => openFilmPanel("shots"),
  },
  "shot.add": {
    label: "New shot",
    group: "Playback",
    Icon: Plus,
    run: () => addShot(currentShotIndex(usePlayback.getState().time)),
  },
  "shot.duplicate": {
    label: "Duplicate shot",
    group: "Playback",
    Icon: Copy,
    run: () => duplicateShot(playheadShot().id),
  },
  "shot.delete": {
    label: "Delete shot",
    group: "Playback",
    Icon: Trash2,
    run: () => deleteShot(playheadShot().id),
    isDisabled: () => currentShots().length === 1,
  },
  "shot.preview": {
    label: "Play this shot",
    group: "Playback",
    Icon: Play,
    run: () => previewShot(currentShotIndex(usePlayback.getState().time)),
  },
  "view.grid": displayCommand("showGrid", "Grid", Grid3x3, [{ key: "G" }]),
  "view.axes": displayCommand("showAxes", "World axes", Axis3d),
  "view.lights": displayCommand("showLights", "Light icons", Lightbulb),
  "view.cameras": displayCommand("showCameras", "Camera icons", Camera),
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
    run: exportImage,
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
  const shot = () => currentShots()[index];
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
