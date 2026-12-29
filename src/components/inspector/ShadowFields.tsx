import { MAX_SHADOW_LIGHTS } from "../../lighting/shadows";
import {
  shadowResolutions,
  type LightType,
  type ShadowSettings,
} from "../../lighting/types";
import {
  createLightSettings,
  qualitySizes,
  shadowLimits,
} from "../../lighting/values";
import { useScene } from "../../store/useSceneStore";
import { CheckSetting, NumberSetting, SelectSetting } from "../controls/settings";

type Props = {
  shadow: ShadowSettings;
  /** Directional lights have a box instead of a cone. */
  type: LightType;
  disabled?: boolean;
  onChange: (patch: Partial<ShadowSettings>) => void;
};

type NumberKey = keyof typeof shadowLimits;

/** The shadow settings of a light or of the sun. */
export default function ShadowFields({
  shadow,
  type,
  disabled,
  onChange,
}: Props) {
  const quality = useScene((state) => state.render.shadowQuality);
  const start = createLightSettings(type).shadow;

  function field(
    key: NumberKey,
    label: string,
    range: { min?: number; max: number; step: number },
    unit?: string,
  ) {
    return (
      <NumberSetting
        label={label}
        unit={unit}
        value={shadow[key]}
        limits={shadowLimits[key]}
        {...range}
        disabled={disabled}
        isChanged={shadow[key] !== start[key]}
        onReset={() => onChange({ [key]: start[key] })}
        onChange={(value) => onChange({ [key]: value })}
      />
    );
  }

  return (
    <>
      <CheckSetting
        label="Casts shadows"
        value={shadow.enabled}
        disabled={disabled}
        onChange={(enabled) => onChange({ enabled })}
      />
      {shadow.enabled && (
        <>
          <SelectSetting
            label="Shadow detail"
            value={shadow.resolution}
            disabled={disabled}
            options={[
              { value: "auto", label: `Project (${qualitySizes[quality]})` },
              ...shadowResolutions.map((size) => ({
                value: size,
                label: `${size} × ${size}`,
              })),
            ]}
            onChange={(resolution) => onChange({ resolution })}
          />
          {field("strength", "Shadow strength", { max: 1, step: 0.01 })}
          {field("radius", "Softness", { max: 12, step: 0.1 })}
          {type === "directional" &&
            field("size", "Shadow area", { min: 1, max: 60, step: 0.5 }, "m")}
          <details className="palettes">
            <summary>Correct shadow errors</summary>
            <p className="hint">
              Dark stripes on a surface: raise the normal offset a little.
              Shadows that do not touch their object: lower it, or move the bias
              toward zero. Blocky edges: use more detail, or a smaller shadow
              area. A shadow that ends too early: raise the far distance.
            </p>
            {field("bias", "Bias", { min: -0.01, max: 0.01, step: 0.0001 })}
            {field("normalBias", "Normal offset", { max: 0.2, step: 0.005 })}
            {field("near", "Near distance", { min: 0.01, max: 10, step: 0.05 }, "m")}
            {field("far", "Far distance", { min: 1, max: 200, step: 1 }, "m")}
          </details>
          {type === "point" && (
            <p className="hint">
              A point light draws its shadow in six directions, so it needs six
              times the memory of a spot light.
            </p>
          )}
        </>
      )}
      <p className="hint">
        Up to {MAX_SHADOW_LIGHTS} lights of a scene can cast shadows.
      </p>
    </>
  );
}
