import { create } from "zustand";
import { createRiverRunScene } from "../scene/factory";
import type { SceneData } from "../scene/types";

/**
 * Holds only the scene data, which can be saved as JSON. Use the functions in
 * scene/actions.ts to change it, because they check locks and the selection.
 */
export const useScene = create<SceneData>(() => createRiverRunScene());
