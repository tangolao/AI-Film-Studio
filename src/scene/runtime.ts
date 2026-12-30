import { useSyncExternalStore } from "react";
import type { Object3D } from "three";
import type { MaterialTarget } from "../materials/changes";
import type { ObjectId, Vector } from "./types";

/*
 * Live Three.js objects. They exist only while the viewport is open and are
 * never saved. The scene data in useSceneStore stays the source of truth.
 */

const nodes = new Map<ObjectId, Object3D>();
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

export function getNode(id: ObjectId): Object3D | undefined {
  return nodes.get(id);
}

/** Connects a Three.js object to scene data. Returns the cleanup function. */
export function registerNode(id: ObjectId, node: Object3D) {
  node.userData.objectId = id;
  nodes.set(id, node);
  notify();
  return () => {
    // The object can already have a new node after it moved to a new parent.
    if (nodes.get(id) !== node) return;
    nodes.delete(id);
    notify();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useNode(id: ObjectId | null): Object3D | undefined {
  return useSyncExternalStore(subscribe, () => (id ? nodes.get(id) : undefined));
}

/** A camera position from a project file. */
type SavedCamera = { position: Vector; target: Vector };

type ViewportApi = {
  /** Finds the start or end mark of a movement in the timeline. */
  pickMotion: (
    clientX: number,
    clientY: number,
  ) => { clipId: string; end: "from" | "to" } | null;
  /** Finds the visible object at a position in the browser window. */
  pick: (clientX: number, clientY: number) => ObjectId | null;
  /** Finds the visible object and the part of its model at a position. */
  pickPart: (clientX: number, clientY: number) => MaterialTarget | null;
  /** Finds the ground below a position in the browser window. */
  groundPoint: (clientX: number, clientY: number) => Vector | null;
  /** Moves the camera so that the objects fill the view. */
  frame: (ids: ObjectId[]) => void;
  /** The perspective camera, which is saved with the project. */
  getCamera: () => SavedCamera;
  /** The point that the camera looks at. */
  getTarget: () => [number, number, number];
  /** Moves the free camera of the editor. */
  setCamera: (position: Vector, target: Vector) => void;
};

/** A finished picture of the 3D view. */
type Capture = { url: string; width: number; height: number };

/** Actions that need the live camera. The viewport fills this in. */
export const viewportRuntime: {
  api: ViewportApi | null;
  /** True after a press on the transform gizmo, so it is not a selection. */
  gizmoPressed: boolean;
  /** Where the camera starts after a project opens. */
  savedCamera: SavedCamera | null;
  /** Draws the final image without any helpers. */
  capture: (() => Capture | null) | null;
  /**
   * Draws the film at an exact time and size. The same input always gives the
   * same picture, which a video export needs.
   */
  renderFrame: ((time: number, width: number, height: number) => string) | null;
  /** Groups of icons that the user can click. */
  marks: Set<Object3D>;
  /** The start and end marks of movements in the timeline. */
  motionMarks: Object3D | null;
  draw: (() => void) | null;
} = {
  api: null,
  gizmoPressed: false,
  savedCamera: null,
  capture: null,
  renderFrame: null,
  marks: new Set(),
  motionMarks: null,
  draw: null,
};
