import { create } from "zustand";
import type { ObjectId, TransformKey } from "../scene/types";

export const tools = ["select", "translate", "rotate", "scale"] as const;
export type Tool = (typeof tools)[number];

/** The transform value that each tool changes. */
export const toolTransforms: Record<Exclude<Tool, "select">, TransformKey> = {
  translate: "position",
  rotate: "rotation",
  scale: "scale",
};

export const orthographicViews = [
  "front",
  "back",
  "left",
  "right",
  "top",
] as const;
export type OrthographicView = (typeof orthographicViews)[number];
/** "camera" looks through a cinematic camera. */
export type View = "perspective" | "camera" | OrthographicView;

export type SnapSettings = {
  enabled: boolean;
  /** "step" counts from the start of the drag. "grid" uses the world grid. */
  target: "step" | "grid";
  distance: number;
  /** In degrees. */
  angle: number;
  scale: number;
};

export const inspectorTabs = [
  "object",
  "material",
  "world",
  "render",
  "timeline",
] as const;
export type InspectorTab = (typeof inspectorTabs)[number];

export const previewSources = ["film", "active", "selected"] as const;
export type PreviewSource = (typeof previewSources)[number];

/** Lines over the picture that help with the composition. */
export const guides = [
  "thirds",
  "cross",
  "grid",
  "golden",
  "diagonal",
  "action",
  "title",
] as const;
export type Guide = (typeof guides)[number];

type EditorStore = {
  inspectorTab: InspectorTab;
  /** The last item is the active object, which the inspector shows. */
  selectedIds: ObjectId[];
  renamingId: ObjectId | null;
  /** Objects that are closed in the outliner. */
  closedIds: ObjectId[];
  tool: Tool;
  space: "world" | "local";
  snap: SnapSettings;
  view: View;
  /** The camera of the camera view. Null shows the film with all its cuts. */
  viewCameraId: ObjectId | null;
  /** Navigation in the camera view moves the camera. */
  cameraLock: boolean;
  /** Changes when the camera must go back to the current shot. */
  cameraReset: number;
  showGrid: boolean;
  showAxes: boolean;
  /** Icons, frames, and paths of the cinematic cameras. */
  showCameras: boolean;
  showEnvironment: boolean;
  /** The small window with the picture of a cinematic camera. */
  preview: PreviewSource | null;
  guides: Guide[];
  showGuides: boolean;
  /** The part of the shots tab that is open. */
  filmTab: "shots" | "cameras";
  /** Icons and lines for the lights. The lights themselves stay on. */
  showLights: boolean;
  update: (patch: Partial<Omit<EditorStore, "update">>) => void;
};

// Editor state is about how the user works, not about what is in the scene.
export const useEditor = create<EditorStore>((set) => ({
  inspectorTab: "object",
  selectedIds: [],
  renamingId: null,
  closedIds: [],
  tool: "select",
  space: "world",
  snap: { enabled: false, target: "step", distance: 0.5, angle: 15, scale: 0.1 },
  view: "perspective",
  viewCameraId: null,
  cameraLock: false,
  cameraReset: 0,
  showGrid: true,
  showAxes: true,
  showCameras: true,
  showEnvironment: true,
  preview: null,
  guides: ["thirds"],
  showGuides: false,
  filmTab: "shots",
  showLights: true,
  update: (patch) => set(patch),
}));

export function activeIdOf(state: Pick<EditorStore, "selectedIds">) {
  return state.selectedIds.at(-1) ?? null;
}
