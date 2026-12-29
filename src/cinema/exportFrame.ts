import type { RenderSettings } from "../rendering/types";
import { ratioOf } from "./lens";
import type { Size } from "./types";
import { exportLimits } from "../rendering/settings";

type ExportSettings = Pick<
  RenderSettings,
  "exportSize" | "exportRatio" | "exportCustom"
>;

/** The shape of an exported image. */
export function exportShape(
  { exportSize, exportRatio, exportCustom }: ExportSettings,
  ownRatio: number,
) {
  if (exportSize === "custom") return ratioOf(exportCustom);
  return exportRatio ? ratioOf(exportRatio) : ownRatio;
}

/**
 * The size of an exported image in pixels. The number that the user chooses is
 * the shorter side, so 1080 gives 1920 × 1080 and also 1080 × 1920.
 */
export function exportFrame(
  settings: ExportSettings,
  ownRatio: number,
  viewHeight: number,
): Size {
  const { exportSize, exportCustom } = settings;
  if (exportSize === "custom") return exportCustom;
  const ratio = exportShape(settings, ownRatio);
  const height =
    exportSize === "view"
      ? viewHeight
      : ratio >= 1
        ? exportSize
        : exportSize / ratio;
  const [min, max] = exportLimits;
  // Very long images shrink as a whole, so their shape stays the same.
  const fit = Math.min(1, max / height, max / (height * ratio));
  const side = (value: number) => Math.max(min, Math.round(value * fit));
  return { width: side(height * ratio), height: side(height) };
}
