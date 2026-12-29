import type { OriginalMaterial } from "../../materials/style";
import type {
  MaterialKey,
  MaterialStyle,
  MaterialType,
  MaterialValues,
  TextureSettings,
  TextureSlot,
} from "../../materials/types";

/**
 * What the material fields need. The inspector connects them with the scene and
 * its undo history, and the library connects them with a saved material.
 */
export type MaterialEditor = {
  style: MaterialStyle;
  start: MaterialStyle | null;
  original: OriginalMaterial | null;
  disabled: boolean;
  setValues: (patch: Partial<MaterialValues>) => void;
  resetValue: (key: MaterialKey) => void;
  /** Undefined brings the original back. Null shows no texture. */
  setTexture: (
    slot: TextureSlot,
    settings: TextureSettings | null | undefined,
    isNewTexture: boolean,
  ) => void;
  setType: (type: MaterialType) => void;
};
