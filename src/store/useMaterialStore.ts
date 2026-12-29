import { create } from "zustand";
import type { MaterialStyle, PartKey } from "../materials/types";

type CopiedMaterial = {
  name: string;
  /** Works on every object. */
  style: MaterialStyle;
  /** Only the changes, for another copy of the same model. */
  changes: MaterialStyle;
  sourceAsset: string | null;
};

type MaterialStore = {
  /** The part of the active object that the inspector shows. */
  part: PartKey;
  copied: CopiedMaterial | null;
  setPart: (part: PartKey) => void;
};

// How the user works with materials. The materials are in the scene.
export const useMaterials = create<MaterialStore>((set) => ({
  part: "material:0",
  copied: null,
  setPart: (part) => set({ part }),
}));
