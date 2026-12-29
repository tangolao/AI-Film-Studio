import { parseRatio } from "../cinema/schema";
import { readNumbers } from "../lighting/schema";
import { shadowQualities } from "../lighting/types";
import { choice, color, fail, flag, number, record } from "../project/checks";
import { exportLimits, renderLimits } from "./settings";
import {
  exportSizes,
  exportSources,
  toneMappings,
  type RenderSettings,
} from "./types";

export function parseRender(value: unknown, path: string): RenderSettings {
  const data = record(value, path);
  const effects = record(data.effects, `${path}.effects`);
  const part = (name: keyof RenderSettings["effects"]) => {
    const partPath = `${path}.effects.${name}`;
    const values = record(effects[name], partPath);
    return {
      values,
      partPath,
      isOn: () => flag(values.enabled, `${partPath}.enabled`),
      numbers: readNumbers(values, renderLimits[name], partPath),
    };
  };
  const [bloom, occlusion, focus, colors, grade, vignette] = [
    part("bloom"),
    part("occlusion"),
    part("depthOfField"),
    part("color"),
    part("grade"),
    part("vignette"),
  ];
  const custom = record(data.exportCustom, `${path}.exportCustom`);
  const exportSize = exportSizes.find((size) => size === data.exportSize);
  if (exportSize === undefined) fail(`${path}.exportSize`, "is not a size");

  return {
    toneMapping: choice(data.toneMapping, toneMappings, `${path}.toneMapping`),
    exposure: number(data.exposure, `${path}.exposure`, ...renderLimits.exposure),
    shadowQuality: choice(
      data.shadowQuality,
      shadowQualities,
      `${path}.shadowQuality`,
    ),
    exportSource: choice(
      data.exportSource,
      exportSources,
      `${path}.exportSource`,
    ),
    exportRatio:
      data.exportRatio === null
        ? null
        : parseRatio(data.exportRatio, `${path}.exportRatio`),
    exportSize,
    exportCustom: {
      width: Math.round(
        number(custom.width, `${path}.exportCustom.width`, ...exportLimits),
      ),
      height: Math.round(
        number(custom.height, `${path}.exportCustom.height`, ...exportLimits),
      ),
    },
    transparent: flag(data.transparent, `${path}.transparent`),
    effects: {
      bloom: { enabled: bloom.isOn(), ...bloom.numbers },
      occlusion: { enabled: occlusion.isOn(), ...occlusion.numbers },
      depthOfField: {
        enabled: focus.isOn(),
        auto: flag(focus.values.auto, `${focus.partPath}.auto`),
        ...focus.numbers,
      },
      color: colors.numbers,
      grade: {
        shadows: color(grade.values.shadows, `${grade.partPath}.shadows`),
        highlights: color(
          grade.values.highlights,
          `${grade.partPath}.highlights`,
        ),
        ...grade.numbers,
      },
      vignette: vignette.numbers,
    } as RenderSettings["effects"],
  };
}
