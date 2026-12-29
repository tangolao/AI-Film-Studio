import { useCallback } from "react";
import type { Object3D } from "three";
import { viewportRuntime } from "../../../scene/runtime";

/** Returns a ref for a group of icons that the user can click. */
export function useMarks() {
  return useCallback((group: Object3D | null) => {
    if (!group) return;
    viewportRuntime.marks.add(group);
    return () => {
      viewportRuntime.marks.delete(group);
    };
  }, []);
}
