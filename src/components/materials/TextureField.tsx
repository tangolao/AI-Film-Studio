import { FileSearch, Upload } from "lucide-react";
import type { ReactNode } from "react";
import { askRelinkAsset, chooseTexture } from "../../assets/assetActions";
import type { TextureAsset } from "../../assets/types";
import {
  createTextureSettings,
  type ResolvedStyle,
} from "../../materials/style";
import {
  textureFilters,
  textureWraps,
  type TextureSettings,
  type TextureSlot,
} from "../../materials/types";
import { useAsset, useAssets, useFileProblem } from "../../store/useAssetStore";
import AssetThumbnail from "../assets/AssetThumbnail";
import NumberField from "../controls/NumberField";
import Slider from "../controls/Slider";
import type { MaterialEditor } from "./types";

const slotNames: Record<TextureSlot, string> = {
  color: "Base color",
  normal: "Normal",
  roughness: "Roughness",
  metalness: "Metalness",
  ao: "Ambient occlusion",
  emissive: "Glow",
  alpha: "Alpha",
  bump: "Bump",
  displacement: "Displacement",
  gradient: "Toon gradient",
};

const wrapNames = { repeat: "Repeat", mirror: "Mirror", clamp: "Once" };
const filterNames = { smooth: "Smooth", sharp: "Sharp pixels" };

const FROM_MODEL = "model";
const NONE = "none";

function PairField({
  label,
  value,
  step,
  disabled,
  onChange,
}: {
  label: string;
  value: [number, number];
  step: number;
  disabled: boolean;
  onChange: (value: [number, number]) => void;
}) {
  return (
    <div className="pair-row" role="group" aria-label={label}>
      <span>{label}</span>
      {(["x", "y"] as const).map((axis, index) => (
        <NumberField
          key={axis}
          label={`${label} ${axis.toUpperCase()}`}
          axis={axis}
          value={value[index]}
          step={step}
          min={-1000}
          max={1000}
          disabled={disabled}
          onChange={(next) =>
            onChange(index === 0 ? [next, value[1]] : [value[0], next])
          }
        />
      ))}
    </div>
  );
}

function Mapping({
  settings,
  disabled,
  onChange,
}: {
  settings: TextureSettings;
  disabled: boolean;
  onChange: (patch: Partial<TextureSettings>) => void;
}) {
  const { repeat, offset, center, rotation, wrap, filter, flipY } = settings;
  return (
    <details className="texture-mapping">
      <summary>Position and size</summary>
      <PairField
        label="Repeat"
        value={repeat}
        step={0.1}
        disabled={disabled}
        onChange={(value) => onChange({ repeat: value })}
      />
      <PairField
        label="Offset"
        value={offset}
        step={0.01}
        disabled={disabled}
        onChange={(value) => onChange({ offset: value })}
      />
      <Slider
        label="Rotation"
        value={(rotation * 180) / Math.PI}
        min={-180}
        max={180}
        step={1}
        digits={0}
        disabled={disabled}
        onChange={(value) => onChange({ rotation: (value * Math.PI) / 180 })}
      />
      <PairField
        label="Center"
        value={center}
        step={0.05}
        disabled={disabled}
        onChange={(value) => onChange({ center: value })}
      />
      <label className="select-row">
        <span>Outside the image</span>
        <select
          value={wrap}
          disabled={disabled}
          onChange={(event) =>
            onChange({ wrap: event.target.value as TextureSettings["wrap"] })
          }
        >
          {textureWraps.map((item) => (
            <option key={item} value={item}>
              {wrapNames[item]}
            </option>
          ))}
        </select>
      </label>
      <label className="select-row">
        <span>Filter</span>
        <select
          value={filter}
          disabled={disabled}
          onChange={(event) =>
            onChange({
              filter: event.target.value as TextureSettings["filter"],
            })
          }
        >
          {textureFilters.map((item) => (
            <option key={item} value={item}>
              {filterNames[item]}
            </option>
          ))}
        </select>
      </label>
      <label className="check-row">
        <input
          type="checkbox"
          checked={flipY}
          disabled={disabled}
          onChange={(event) => onChange({ flipY: event.target.checked })}
        />
        Upside down
      </label>
    </details>
  );
}

type Props = {
  slot: TextureSlot;
  editor: MaterialEditor;
  resolved: ResolvedStyle;
  /** The strength of this texture. It shows only when there is a texture. */
  children?: ReactNode;
};

export default function TextureField({
  slot,
  editor: { style, original, disabled, setTexture },
  resolved,
  children,
}: Props) {
  const name = slotNames[slot];
  const settings = style.textures[slot];
  const asset = useAsset(settings?.assetId ?? null);
  const problem = useFileProblem(asset);
  const records = useAssets((state) => state.records);
  const textures = Object.values(records)
    .filter((item): item is TextureAsset => item.type === "texture")
    .sort((a, b) => a.name.localeCompare(b.name));

  const hasOriginal =
    style.base === "original" && original?.textures[slot] !== undefined;
  const isEmbedded = resolved.embedded[slot] !== undefined;
  const isMissing = !!settings && (!asset || problem !== undefined);

  function use(assetId: string) {
    // A replacement keeps the position of the old texture.
    const next = settings
      ? { ...settings, assetId }
      : createTextureSettings(assetId);
    setTexture(slot, next, true);
  }

  return (
    <div className="texture-field" role="group" aria-label={`${name} texture`}>
      <span className="texture-picture" aria-hidden="true">
        {asset && !isMissing && <AssetThumbnail asset={asset} />}
      </span>
      <label>
        <span>{name}</span>
        <select
          value={settings?.assetId ?? (isEmbedded ? FROM_MODEL : NONE)}
          disabled={disabled}
          onChange={({ target: { value } }) => {
            if (value === FROM_MODEL) setTexture(slot, undefined, true);
            else if (value === NONE) {
              setTexture(slot, hasOriginal ? null : undefined, true);
            } else use(value);
          }}
        >
          <option value={NONE}>None</option>
          {hasOriginal && <option value={FROM_MODEL}>From the model</option>}
          {settings && !records[settings.assetId] && (
            <option value={settings.assetId}>
              {asset?.name ?? "Unknown texture"}
            </option>
          )}
          {textures.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="row-button"
        aria-label={`Import a ${name.toLowerCase()} texture`}
        data-tooltip="Import image"
        disabled={disabled}
        onClick={async () => {
          const texture = await chooseTexture();
          if (texture) use(texture.id);
        }}
      >
        <Upload size={14} aria-hidden="true" />
      </button>
      {isMissing && (
        <p className="problem-text" role="alert">
          The image is {problem === "damaged" ? "damaged" : "not in this browser"}
          , so the material shows without it.
          {asset && (
            <button
              type="button"
              className="button"
              onClick={() => void askRelinkAsset(asset.id, asset.name)}
            >
              <FileSearch size={14} aria-hidden="true" />
              Find file
            </button>
          )}
        </p>
      )}
      {(settings || isEmbedded) && (
        <div className="texture-details">
          {children}
          {settings && (
            <Mapping
              settings={settings}
              disabled={disabled}
              onChange={(patch) =>
                setTexture(slot, { ...settings, ...patch }, false)
              }
            />
          )}
        </div>
      )}
    </div>
  );
}
