import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { palettes } from "../../materials/presets";
import {
  lostByType,
  resolveStyle,
  typeTextures,
  typeValues,
  type ResolvedStyle,
} from "../../materials/style";
import {
  materialTypes,
  type MaterialKey,
  type MaterialType,
  type MaterialValues,
} from "../../materials/types";
import { useUi } from "../../store/useUiStore";
import Slider from "../controls/Slider";
import TextField from "../controls/TextField";
import TextureField from "./TextureField";
import type { MaterialEditor } from "./types";

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const typeNames: Record<MaterialType, string> = {
  standard: "Standard",
  physical: "Physical",
  toon: "Toon",
  unlit: "Unlit",
};

const typeHints: Record<MaterialType, string> = {
  standard: "For most surfaces.",
  physical: "Adds clearcoat and glass. It takes longer to draw.",
  toon: "Cartoon shading with clear steps of light.",
  unlit: "Always shows the full color, without light and shadow.",
};

type FieldProps = {
  editor: MaterialEditor;
  resolved: ResolvedStyle;
  id: MaterialKey;
};

/** Adds a button that brings the value back when it was changed. */
function Resettable({
  editor: { style, start, disabled, resetValue },
  id,
  label,
  children,
}: Pick<FieldProps, "editor" | "id"> & { label: string; children: ReactNode }) {
  const isChanged =
    style.values[id] !== undefined && style.values[id] !== start?.values[id];
  const text = `Reset ${label.toLowerCase()}`;
  return (
    <div className="material-field">
      {children}
      <button
        type="button"
        className="row-button"
        aria-label={text}
        data-tooltip={text}
        disabled={disabled || !isChanged}
        onClick={() => resetValue(id)}
      >
        <RotateCcw size={13} aria-hidden="true" />
      </button>
    </div>
  );
}

type NumberKey = {
  [Key in MaterialKey]: MaterialValues[Key] extends number ? Key : never;
}[MaterialKey];

function ValueSlider({
  editor,
  resolved,
  id,
  label,
  max = 1,
  min = 0,
  step = 0.01,
}: Omit<FieldProps, "id"> & {
  id: NumberKey;
  label: string;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <Resettable editor={editor} id={id} label={label}>
      <Slider
        label={label}
        value={resolved.values[id]}
        min={min}
        max={max}
        step={step}
        digits={step >= 1 ? 0 : 2}
        disabled={editor.disabled}
        onChange={(value) => editor.setValues({ [id]: value })}
      />
    </Resettable>
  );
}

function ValueCheck({
  editor,
  resolved,
  id,
  label,
}: Omit<FieldProps, "id"> & {
  id: "transparent" | "doubleSided" | "flatShading";
  label: string;
}) {
  return (
    <Resettable editor={editor} id={id} label={label}>
      <label className="check-row">
        <input
          type="checkbox"
          checked={resolved.values[id]}
          disabled={editor.disabled}
          onChange={(event) => editor.setValues({ [id]: event.target.checked })}
        />
        {label}
      </label>
    </Resettable>
  );
}

function ValueColor({
  editor,
  resolved,
  id,
  label,
}: Omit<FieldProps, "id"> & { id: "color" | "emissive"; label: string }) {
  const value = resolved.values[id];
  return (
    <Resettable editor={editor} id={id} label={label}>
      <div className="color-row">
        <span>{label}</span>
        <input
          type="color"
          aria-label={label}
          value={value}
          disabled={editor.disabled}
          onChange={(event) => editor.setValues({ [id]: event.target.value })}
        />
        <TextField
          label={`${label} code`}
          value={value}
          disabled={editor.disabled}
          isValid={(text) => HEX_COLOR.test(text.trim())}
          onCommit={(text) =>
            editor.setValues({ [id]: text.trim().toLowerCase() })
          }
        />
      </div>
    </Resettable>
  );
}

function Palettes({ editor }: { editor: MaterialEditor }) {
  return (
    <details className="palettes">
      <summary>Color palettes</summary>
      {palettes.map(({ name, colors }) => (
        <div key={name} role="group" aria-label={`${name} colors`}>
          <span aria-hidden="true">{name}</span>
          {colors.map((color) => (
            <button
              key={color}
              type="button"
              className="swatch"
              style={{ background: color }}
              aria-label={`${name} ${color}`}
              data-tooltip={color}
              disabled={editor.disabled}
              onClick={() => editor.setValues({ color })}
            />
          ))}
        </div>
      ))}
    </details>
  );
}

/** Asks before a change of the type would hide something. */
async function confirmType(
  editor: MaterialEditor,
  resolved: ResolvedStyle,
  next: MaterialType,
) {
  const lost = lostByType(resolved, editor.style.textures, next);
  if (lost.length > 0) {
    const answer = await useUi.getState().ask({
      title: `Change the type to ${typeNames[next].toLowerCase()}?`,
      text: `This type does not show: ${lost.join(", ")}. Your settings are kept and come back when you change the type again.`,
      actions: [{ id: "change", label: "Change type", isPrimary: true }],
    });
    if (!answer) return;
  }
  editor.setType(next);
}

type Props = {
  editor: MaterialEditor;
  /** Names of meshes without texture coordinates. */
  withoutUv?: string[];
};

/** All settings of a material that its type supports. */
export default function MaterialFields({ editor, withoutUv = [] }: Props) {
  const resolved = resolveStyle(editor.style, editor.original);
  const { type, values } = resolved;
  const has = (key: MaterialKey) => typeValues[type].includes(key);
  const shared = { editor, resolved };

  return (
    <div className="material-fields">
      <label className="select-row">
        <span>Type</span>
        <select
          value={type}
          disabled={editor.disabled}
          onChange={(event) =>
            void confirmType(
              editor,
              resolved,
              event.target.value as MaterialType,
            )
          }
        >
          {materialTypes.map((item) => (
            <option key={item} value={item}>
              {typeNames[item]}
            </option>
          ))}
        </select>
      </label>
      <p className="hint">{typeHints[type]}</p>

      <ValueColor {...shared} id="color" label="Base color" />
      <Palettes editor={editor} />
      {has("bands") && !editor.style.textures.gradient && (
        <>
          <ValueSlider {...shared} id="bands" label="Shading bands" min={2} max={8} step={1} />
          <ValueSlider {...shared} id="shade" label="Shadow brightness" />
        </>
      )}
      {has("roughness") && (
        <ValueSlider {...shared} id="roughness" label="Roughness" />
      )}
      {has("metalness") && (
        <ValueSlider {...shared} id="metalness" label="Metalness" />
      )}
      <ValueSlider {...shared} id="opacity" label="Opacity" />
      <ValueCheck {...shared} id="transparent" label="Transparent" />
      <ValueSlider {...shared} id="alphaTest" label="Alpha cutoff" />
      <ValueCheck {...shared} id="doubleSided" label="Show both sides" />
      {has("flatShading") && (
        <ValueCheck {...shared} id="flatShading" label="Flat shading" />
      )}
      {has("emissive") && (
        <>
          <ValueColor {...shared} id="emissive" label="Glow color" />
          <ValueSlider
            {...shared}
            id="emissiveIntensity"
            label="Glow strength"
            max={Math.max(5, values.emissiveIntensity)}
            step={0.05}
          />
        </>
      )}
      {has("clearcoat") && (
        <>
          <ValueSlider {...shared} id="clearcoat" label="Clearcoat" />
          <ValueSlider
            {...shared}
            id="clearcoatRoughness"
            label="Clearcoat roughness"
          />
          <ValueSlider {...shared} id="transmission" label="Transmission" />
          {values.transmission > 0 && (
            <>
              <ValueSlider
                {...shared}
                id="thickness"
                label="Thickness"
                max={Math.max(5, values.thickness)}
              />
              <ValueSlider {...shared} id="ior" label="Index of refraction" min={1} max={2.333} />
            </>
          )}
        </>
      )}

      <h4>Textures</h4>
      {withoutUv.length > 0 && (
        <p className="warning-text" role="note">
          {withoutUv.slice(0, 3).join(", ")}
          {withoutUv.length > 3 && ` and ${withoutUv.length - 3} more`}{" "}
          {withoutUv.length === 1 ? "has" : "have"} no texture coordinates (UV),
          so an image shows as one flat color. Add them in a 3D program such as
          Blender.
        </p>
      )}
      {typeTextures[type].map((slot) => (
        <TextureField key={slot} slot={slot} editor={editor} resolved={resolved}>
          {slot === "normal" && (
            <ValueSlider {...shared} id="normalScale" label="Normal strength" max={5} />
          )}
          {slot === "ao" && (
            <ValueSlider {...shared} id="aoIntensity" label="Occlusion strength" max={3} />
          )}
          {slot === "bump" && (
            <ValueSlider {...shared} id="bumpScale" label="Bump strength" max={20} step={0.1} />
          )}
          {slot === "displacement" && (
            <ValueSlider {...shared} id="displacementScale" label="Displacement" max={2} />
          )}
        </TextureField>
      ))}
    </div>
  );
}
