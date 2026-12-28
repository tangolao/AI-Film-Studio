import { useSyncExternalStore } from "react";
import type { Object3D } from "three";
import type { ObjectId } from "./types";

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

type ViewportApi = {
  /** Finds the visible object at a position in the browser window. */
  pick: (clientX: number, clientY: number) => ObjectId | null;
  /** Moves the camera so that the objects fill the view. */
  frame: (ids: ObjectId[]) => void;
  /** The point that the camera looks at. */
  getTarget: () => [number, number, number];
};

/** Actions that need the live camera. The viewport fills this in. */
export const viewportRuntime: {
  api: ViewportApi | null;
  /** True after a press on the transform gizmo, so it is not a selection. */
  gizmoPressed: boolean;
} = { api: null, gizmoPressed: false };
