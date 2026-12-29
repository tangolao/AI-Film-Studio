import { RotateCcw } from "lucide-react";
import {
  resetLight,
  resetLightValue,
  setLightShadow,
  setLightTarget,
  setLightType,
  setLightValues,
} from "../../lighting/actions";
import {
  kelvinToColor,
  MAX_KELVIN,
  MIN_KELVIN,
} from "../../lighting/color";
import { lightTarget } from "../../lighting/direction";
import {
  lightTypes,
  type LightKey,
  type LightSettings,
  type LightType,
} from "../../lighting/types";
import {
  canCastShadow,
  createLightSettings,
  hasDirection,
  lightLimits,
  typeKeys,
} from "../../lighting/values";
import type { SceneObject, Vector } from "../../scene/types";
import { usePlayback } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import NumberField from "../controls/NumberField";
import {
  CheckSetting,
  ColorSetting,
  NumberSetting,
  SelectSetting,
} from "../controls/settings";
import ShadowFields from "./ShadowFields";

const typeNames: Record<LightType, string> = {
  directional: "Directional",
  point: "Point",
  spot: "Spot",
  area: "Area",
  hemisphere: "Hemisphere",
  ambient: "Ambient",
};

const typeHints: Record<LightType, string> = {
  directional: "Parallel light in one direction, like the sun. Its place only matters for shadows.",
  point: "Shines in all directions, like a bulb.",
  spot: "A cone of light, like a stage light.",
  area: "A soft glowing panel. It cannot cast shadows, and it does not light toon materials.",
  hemisphere: "One color from above and one from below. It has no shadows, and its place does not matter.",
  ambient: "The same light everywhere. It has no direction and no shadows.",
};

const DEGREES = 180 / Math.PI;
const axes = ["x", "y", "z"] as const;

type NumberKey = keyof typeof lightLimits;
type Range = { min?: number; max: number; step: number };

const fields: Record<
  Exclude<NumberKey, "intensity" | "aimDistance">,
  { label: string; unit?: string; range: Range; factor?: number }
> = {
  distance: {
    label: "Range",
    unit: "m, 0 = no end",
    range: { max: 50, step: 0.1 },
  },
  decay: { label: "Falloff", range: { max: 4, step: 0.05 } },
  angle: {
    label: "Cone angle",
    unit: "°",
    range: { min: 2, max: 180, step: 1 },
    // The data has half of the cone in radians.
    factor: DEGREES * 2,
  },
  penumbra: { label: "Soft edge", range: { max: 1, step: 0.01 } },
  width: { label: "Width", unit: "m", range: { min: 0.05, max: 10, step: 0.05 } },
  height: {
    label: "Height",
    unit: "m",
    range: { min: 0.05, max: 10, step: 0.05 },
  },
};

/** The brightest useful value on the slider. The number field allows more. */
const intensityRanges: Record<LightType, Range> = {
  directional: { max: 10, step: 0.05 },
  point: { max: 100, step: 0.5 },
  spot: { max: 400, step: 1 },
  area: { max: 40, step: 0.1 },
  hemisphere: { max: 5, step: 0.05 },
  ambient: { max: 5, step: 0.05 },
};

function TargetFields({
  object,
  locked,
}: {
  object: SceneObject;
  locked: boolean;
}) {
  const scene = useScene();
  const target = lightTarget(scene, object.id, usePlayback.getState().time);
  if (!target) return null;
  return (
    <div className="transform-row" role="group" aria-label="Target">
      <h4>Target</h4>
      <span />
      {axes.map((axis, index) => (
        <NumberField
          key={axis}
          label={`Target ${axis.toUpperCase()}`}
          axis={axis}
          value={target[index]}
          step={0.1}
          min={-10_000}
          max={10_000}
          disabled={locked}
          onChange={(value) => {
            const next: Vector = [...target];
            next[index] = value;
            setLightTarget(object.id, next);
          }}
        />
      ))}
    </div>
  );
}

/** The settings of a light. */
export default function LightSection({
  object,
  light,
  locked,
}: {
  object: SceneObject;
  light: LightSettings;
  locked: boolean;
}) {
  const { id } = object;
  const { type } = light;
  const start = createLightSettings(type);
  const reset = (key: LightKey) => ({
    isChanged: light[key] !== start[key],
    onReset: () => resetLightValue(id, key),
  });

  return (
    <>
      <section className="inspector-section" aria-labelledby="light-title">
        <div className="section-title">
          <h3 id="light-title">Light</h3>
          <button
            type="button"
            className="button icon-button"
            aria-label="Reset light"
            data-tooltip="Reset light"
            disabled={locked}
            onClick={() => resetLight(id)}
          >
            <RotateCcw size={16} aria-hidden="true" />
          </button>
        </div>
        <CheckSetting
          label="Light is on"
          value={light.enabled}
          disabled={locked}
          onChange={(enabled) => setLightValues(id, { enabled })}
        />
        <SelectSetting
          label="Type"
          value={type}
          disabled={locked}
          options={lightTypes.map((value) => ({
            value,
            label: canCastShadow(value)
              ? `${typeNames[value]}, shadows`
              : typeNames[value],
          }))}
          onChange={(value) => setLightType(id, value)}
        />
        <p className="hint">{typeHints[type]}</p>
        <ColorSetting
          label={type === "hemisphere" ? "Color from above" : "Color"}
          value={light.color}
          disabled={locked}
          {...reset("color")}
          onChange={(color) => setLightValues(id, { color, kelvin: null })}
        />
        <NumberSetting
          label="Temperature"
          unit={light.kelvin === null ? "K, not used" : "K"}
          value={light.kelvin ?? 6500}
          min={MIN_KELVIN}
          max={MAX_KELVIN}
          step={50}
          disabled={locked}
          isChanged={light.kelvin !== null}
          onReset={() => resetLightValue(id, "color")}
          onChange={(kelvin) =>
            setLightValues(id, { kelvin, color: kelvinToColor(kelvin) })
          }
        />
        {typeKeys[type].includes("groundColor") && (
          <ColorSetting
            label="Color from below"
            value={light.groundColor}
            disabled={locked}
            {...reset("groundColor")}
            onChange={(groundColor) => setLightValues(id, { groundColor })}
          />
        )}
        <NumberSetting
          label="Brightness"
          value={light.intensity}
          {...intensityRanges[type]}
          limits={lightLimits.intensity}
          disabled={locked}
          {...reset("intensity")}
          onChange={(intensity) => setLightValues(id, { intensity })}
        />
        {typeKeys[type].map((key) => {
          if (key === "groundColor" || !(key in fields)) return null;
          const name = key as keyof typeof fields;
          const { label, unit, range, factor = 1 } = fields[name];
          const [low, high] = lightLimits[name];
          return (
            <NumberSetting
              key={key}
              label={label}
              unit={unit}
              value={light[name] * factor}
              {...range}
              limits={[low * factor, high * factor]}
              disabled={locked}
              {...reset(name)}
              onChange={(value) => setLightValues(id, { [name]: value / factor })}
            />
          );
        })}
        {hasDirection(type) && <TargetFields object={object} locked={locked} />}
      </section>
      {canCastShadow(type) && (
        <section className="inspector-section" aria-labelledby="shadow-title">
          <h3 id="shadow-title">Shadow</h3>
          <ShadowFields
            shadow={light.shadow}
            type={type}
            disabled={locked}
            onChange={(patch) => setLightShadow(id, patch)}
          />
        </section>
      )}
    </>
  );
}
