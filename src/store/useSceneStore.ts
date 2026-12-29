import { create } from "zustand";
import { createRiverRunScene } from "../scene/factory";
import type { SceneData } from "../scene/types";

/**
 * Holds only the scene data, which can be saved as JSON. Use the functions in
 * scene/actions.ts to change it. They check locks and record the history.
 */
export const useScene = create<SceneData>(() => createRiverRunScene());
