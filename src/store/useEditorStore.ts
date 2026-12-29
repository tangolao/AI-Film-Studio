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
export type View = "perspective" | OrthographicView;

export type SnapSettings = {
  enabled: boolean;
  /** "step" counts from the start of the drag. "grid" uses the world grid. */
  target: "step" | "grid";
  distance: number;
  /** In degrees. */
  angle: number;
  scale: number;
};

export const inspectorTabs = ["object", "material"] as const;
export type InspectorTab = (typeof inspectorTabs)[number];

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
  /** Changes when the camera must go back to the current shot. */
  cameraReset: number;
  showGrid: boolean;
  showAxes: boolean;
  showEnvironment: boolean;
  /** True while an image is saved. Editing helpers are hidden then. */
  exporting: boolean;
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
  cameraReset: 0,
  showGrid: true,
  showAxes: true,
  showEnvironment: true,
  exporting: false,
  update: (patch) => set(patch),
}));

export function activeIdOf(state: Pick<EditorStore, "selectedIds">) {
  return state.selectedIds.at(-1) ?? null;
}
