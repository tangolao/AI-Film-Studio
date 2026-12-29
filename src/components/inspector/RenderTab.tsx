import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { exportFrame } from "../../cinema/exportFrame";
import { ratioOf } from "../../cinema/lens";
import {
  resetEffect,
  setEffect,
  setRender,
} from "../../lighting/actions";
import {
  activeShadows,
  MANY_SHADOW_LIGHTS,
  MAX_SHADOW_LIGHTS,
  shadowMemory,
} from "../../lighting/shadows";
import { shadowQualities, type ShadowQuality } from "../../lighting/types";
import { qualitySizes } from "../../lighting/values";
import {
  defaultRender,
  exportLimits,
  previewQualities,
  qualityProfiles,
  renderLimits,
  type PreviewQuality,
} from "../../rendering/settings";
import {
  exportSizes,
  exportSources,
  toneMappings,
  type EffectName,
  type EffectSettings,
  type ExportSource,
  type ToneMappingName,
} from "../../rendering/types";
import { useEditor } from "../../store/useEditorStore";
import { usePreferences } from "../../store/usePreferencesStore";
import { useShotIndex } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { useShots } from "../../store/useTimelineStore";
import { formatSize } from "../../utils/formatSize";
import CommandButton from "../controls/CommandButton";
import {
  CheckSetting,
  ColorSetting,
  NumberRow,
  NumberSetting,
  SelectSetting,
} from "../controls/settings";
import RatioFields from "./RatioFields";

const toneNames: Record<ToneMappingName, string> = {
  aces: "ACES film",
  agx: "AgX, soft colors",
  neutral: "Neutral, true colors",
  cineon: "Cineon",
  reinhard: "Reinhard",
  linear: "Linear",
  none: "None",
};

const qualityNames: Record<PreviewQuality, string> = {
  performance: "Performance",
  balanced: "Balanced",
  high: "High quality",
  cinematic: "Cinematic",
};

const qualityHints: Record<PreviewQuality, string> = {
  performance:
    "The fastest view. It has fewer pixels and simple shadows, and it leaves out ambient occlusion and depth of field.",
  balanced: "Good for most computers.",
  high: "Sharper on high resolution screens, with detailed shadows.",
  cinematic: "Like High quality, with the smoothest edges when effects are on.",
};

const shadowNames: Record<ShadowQuality, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  ultra: "Ultra",
};

/** More memory than this is a problem for many graphics cards. */
const LARGE_SHADOW_MEMORY = 400 * 1024 * 1024;

function PreviewSection() {
  const quality = usePreferences((state) => state.previewQuality);
  const setQuality = usePreferences((state) => state.setPreviewQuality);
  const { effects } = useScene((state) => state.render);
  const cameraBlur = useScene((state) =>
    Object.values(state.objects).some(
      ({ camera }) => camera?.depthOfField.enabled,
    ),
  );
  const hasPreview = useEditor((state) => state.preview !== null);
  const isHeavy = hasPreview && (effects.occlusion.enabled || cameraBlur);
  const isHidden =
    !qualityProfiles[quality].heavyEffects &&
    (effects.occlusion.enabled || effects.depthOfField.enabled || cameraBlur);

  return (
    <section className="inspector-section" aria-labelledby="preview-title">
      <h3 id="preview-title">3D view on this computer</h3>
      <SelectSetting
        label="Preview quality"
        value={quality}
        options={previewQualities.map((value) => ({
          value,
          label: qualityNames[value],
        }))}
        onChange={setQuality}
      />
      <p className="hint">
        {qualityHints[quality]} It never changes the project or exported images.
      </p>
      {isHidden && (
        <p className="warning-text" role="note">
          This project uses effects that this preview does not show. Exported
          images have them.
        </p>
      )}
      {isHeavy && !isHidden && (
        <p className="warning-text" role="note">
          The camera preview draws the effects a second time. Close it, or use
          the Performance quality, when playback is slow.
        </p>
      )}
    </section>
  );
}

function ShadowSection() {
  const scene = useScene();
  const { shadowQuality } = scene.render;
  const count = activeShadows(scene).length;
  const memory = shadowMemory(scene);

  return (
    <section className="inspector-section" aria-labelledby="shadows-title">
      <h3 id="shadows-title">Shadow quality</h3>
      <SelectSetting
        label="Shadow detail"
        value={shadowQuality}
        options={shadowQualities.map((value) => ({
          value,
          label: `${shadowNames[value]} (${qualitySizes[value]})`,
        }))}
        onChange={(value) => setRender({ shadowQuality: value })}
      />
      <p className="hint">
        {count === 0
          ? "No light casts shadows."
          : `${count} ${count === 1 ? "light casts" : "lights cast"} shadows and ${count === 1 ? "needs" : "need"} about ${formatSize(memory)} of graphics memory.`}
      </p>
      {count > MAX_SHADOW_LIGHTS && (
        <p className="warning-text" role="note">
          More than {MAX_SHADOW_LIGHTS} shadows can make objects with textures
          black on some graphics cards. Turn off the shadows of small lights.
        </p>
      )}
      {count > MANY_SHADOW_LIGHTS && count <= MAX_SHADOW_LIGHTS && (
        <p className="warning-text" role="note">
          Many shadows make playback slower, because each one draws the scene
          again.
        </p>
      )}
      {memory > LARGE_SHADOW_MEMORY && (
        <p className="warning-text" role="note">
          The shadows need a lot of graphics memory. Use less detail, or turn
          off the shadows of point lights.
        </p>
      )}
    </section>
  );
}

function EffectGroup({
  name,
  title,
  hint,
  children,
}: {
  name: EffectName;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  const effect = useScene((state) => state.render.effects[name]);
  const start = defaultRender.effects[name];
  const isChanged = Object.entries(effect).some(
    ([key, value]) => value !== start[key as keyof typeof start],
  );
  const label = `Reset ${title.toLowerCase()}`;
  return (
    <div className="effect-group" role="group" aria-label={title}>
      <div className="section-title">
        <h4>{title}</h4>
        <button
          type="button"
          className="row-button"
          aria-label={label}
          data-tooltip={label}
          disabled={!isChanged}
          onClick={() => resetEffect(name)}
        >
          <RotateCcw size={13} aria-hidden="true" />
        </button>
      </div>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

type Limits = Record<string, readonly [number, number]>;

/** A slider for one number of an effect. */
function EffectNumber<Name extends EffectName>({
  name,
  id,
  label,
  max,
  step = 0.01,
  unit,
}: {
  name: Name;
  id: keyof EffectSettings[Name] & string;
  label: string;
  max?: number;
  step?: number;
  unit?: string;
}) {
  const value = useScene(
    (state) => state.render.effects[name][id],
  ) as unknown as number;
  const limits = (renderLimits[name] as unknown as Limits)[id];
  return (
    <NumberSetting
      label={label}
      unit={unit}
      value={value}
      min={limits[0]}
      max={max ?? limits[1]}
      step={step}
      limits={limits}
      onChange={(next) =>
        setEffect(name, { [id]: next } as unknown as Partial<
          EffectSettings[Name]
        >)
      }
    />
  );
}

function EffectSection() {
  const { bloom, occlusion, depthOfField, grade } = useScene(
    (state) => state.render.effects,
  );
  return (
    <section className="inspector-section" aria-labelledby="effects-title">
      <h3 id="effects-title">Image effects</h3>
      <p className="hint">
        These change the finished image. They add no light to the scene, and
        exported images have them too.
      </p>

      <EffectGroup name="color" title="Color">
        <EffectNumber name="color" id="brightness" label="Image brightness" />
        <EffectNumber name="color" id="contrast" label="Contrast" />
        <EffectNumber name="color" id="saturation" label="Saturation" />
        <EffectNumber name="color" id="warmth" label="Warmth" />
      </EffectGroup>

      <EffectGroup name="grade" title="Color grading">
        <EffectNumber name="grade" id="strength" label="Grading strength" />
        {grade.strength > 0 && (
          <>
            <ColorSetting
              label="Dark areas"
              value={grade.shadows}
              onChange={(shadows) => setEffect("grade", { shadows })}
            />
            <ColorSetting
              label="Bright areas"
              value={grade.highlights}
              onChange={(highlights) => setEffect("grade", { highlights })}
            />
          </>
        )}
      </EffectGroup>

      <EffectGroup
        name="bloom"
        title="Bloom"
        hint={
          bloom.enabled
            ? "Only areas brighter than the threshold glow. A value of 1 is plain white, so lamps need a strong emission."
            : undefined
        }
      >
        <CheckSetting
          label="Bright areas glow"
          value={bloom.enabled}
          onChange={(enabled) => setEffect("bloom", { enabled })}
        />
        {bloom.enabled && (
          <>
            <EffectNumber name="bloom" id="strength" label="Glow strength" />
            <EffectNumber name="bloom" id="radius" label="Glow size" />
            <EffectNumber
              name="bloom"
              id="threshold"
              label="Threshold"
              max={3}
            />
          </>
        )}
      </EffectGroup>

      <EffectGroup name="vignette" title="Vignette">
        <EffectNumber name="vignette" id="strength" label="Dark corners" />
        <EffectNumber name="vignette" id="softness" label="Edge softness" />
      </EffectGroup>

      <EffectGroup
        name="occlusion"
        title="Ambient occlusion"
        hint={
          occlusion.enabled
            ? "Darkens corners and contact areas. It only knows what is visible in the image, and it needs time on every frame."
            : undefined
        }
      >
        <CheckSetting
          label="Darken corners between surfaces"
          value={occlusion.enabled}
          onChange={(enabled) => setEffect("occlusion", { enabled })}
        />
        {occlusion.enabled && (
          <>
            <EffectNumber
              name="occlusion"
              id="strength"
              label="Occlusion strength"
            />
            <EffectNumber
              name="occlusion"
              id="radius"
              label="Occlusion size"
              unit="m"
              max={2}
            />
          </>
        )}
      </EffectGroup>

      <EffectGroup
        name="depthOfField"
        title="Depth of field"
        hint={
          depthOfField.enabled
            ? "Only for the editor view and shots without a camera. Cinematic cameras have their own. A quick version of lens blur. Edges of things in front can look too sharp, and clear objects blur with what is behind them."
            : undefined
        }
      >
        <CheckSetting
          label="Blur near and far things"
          value={depthOfField.enabled}
          onChange={(enabled) => setEffect("depthOfField", { enabled })}
        />
        {depthOfField.enabled && (
          <>
            <CheckSetting
              label="Focus on the camera target"
              value={depthOfField.auto}
              onChange={(auto) => setEffect("depthOfField", { auto })}
            />
            {!depthOfField.auto && (
              <EffectNumber
                name="depthOfField"
                id="distance"
                label="Focus distance"
                unit="m"
                max={40}
                step={0.05}
              />
            )}
            <EffectNumber
              name="depthOfField"
              id="range"
              label="Sharp range"
              unit="m"
              max={15}
              step={0.05}
            />
            <EffectNumber
              name="depthOfField"
              id="blur"
              label="Blur strength"
            />
          </>
        )}
      </EffectGroup>
    </section>
  );
}

const sourceNames: Record<ExportSource, string> = {
  view: "The 3D view",
  active: "Main camera",
  shot: "Film at the playhead",
};

/** What a PNG shows, and how large it is. */
function ExportSection() {
  const scene = useScene();
  const { render, film, objects } = scene;
  const { exportSource, exportRatio, exportSize, exportCustom } = render;
  const { transparent } = render;
  const shot = useShots()[useShotIndex()];
  const cameraId = exportSource === "active" ? film.activeCameraId : shot.cameraId;
  const camera =
    exportSource === "view" || !cameraId ? null : objects[cameraId]?.camera;
  const own = camera ? ratioOf(camera.aspect) : null;
  // The size of the 3D view is not known here, so leave it out.
  const isKnown = exportSize !== "view" && (own || exportRatio || exportSize === "custom");
  const frame = isKnown ? exportFrame(render, own ?? 1, 1) : null;
  const shape = frame && frame.width / frame.height;

  return (
    <section className="inspector-section" aria-labelledby="png-title">
      <h3 id="png-title">Export PNG</h3>
      <SelectSetting
        label="Picture of"
        value={exportSource}
        options={exportSources.map((value) => ({
          value,
          label: sourceNames[value],
          disabled: value === "active" && !film.activeCameraId,
        }))}
        onChange={(value) => setRender({ exportSource: value })}
      />
      <SelectSetting
        label="PNG size"
        value={exportSize}
        options={exportSizes.map((value) => ({
          value,
          label:
            value === "view"
              ? "Height of the 3D view"
              : value === "custom"
                ? "Custom"
                : `${value} pixels, shorter side`,
        }))}
        onChange={(value) => setRender({ exportSize: value })}
      />
      {exportSize === "custom" ? (
        <NumberRow
          label="Width and height"
          unit="px"
          fields={(["width", "height"] as const).map((side) => ({
            label: `PNG ${side}`,
            value: exportCustom[side],
            step: 1,
            limits: exportLimits,
            onChange: (value) =>
              setRender({
                exportCustom: { ...exportCustom, [side]: Math.round(value) },
              }),
          }))}
        />
      ) : (
        <RatioFields
          label="PNG shape"
          value={exportRatio}
          emptyLabel="Same as the source"
          onChange={(value) => setRender({ exportRatio: value })}
        />
      )}
      {frame && (
        <p className="hint">
          {frame.width} × {frame.height} pixels.
        </p>
      )}
      {own && shape && Math.abs(shape / own - 1) > 0.01 && (
        <p className="warning-text" role="note">
          The image has another shape than the camera, so its edges are cut off.
        </p>
      )}
      <CheckSetting
        label="Transparent background in PNG"
        value={transparent}
        onChange={(value) => setRender({ transparent: value })}
      />
      <p className="hint">
        Images use the sRGB color space, which every screen and video program can
        show. They always use full quality and never have icons, guides, or the
        grid.
      </p>
      <div className="button-row">
        <CommandButton id="file.exportImage" text="Export PNG" />
      </div>
    </section>
  );
}

/** How the final image looks, and how the preview draws it. */
export default function RenderTab() {
  const { toneMapping, exposure } = useScene((state) => state.render);
  return (
    <>
      <PreviewSection />
      <section className="inspector-section" aria-labelledby="image-title">
        <h3 id="image-title">Final image</h3>
        <SelectSetting
          label="Tone mapping"
          value={toneMapping}
          options={toneMappings.map((value) => ({
            value,
            label: toneNames[value],
          }))}
          isChanged={toneMapping !== defaultRender.toneMapping}
          onReset={() => setRender({ toneMapping: defaultRender.toneMapping })}
          onChange={(value) => setRender({ toneMapping: value })}
        />
        <NumberSetting
          label="Exposure"
          unit={toneMapping === "none" ? "needs tone mapping" : undefined}
          value={exposure}
          max={3}
          limits={renderLimits.exposure}
          disabled={toneMapping === "none"}
          isChanged={exposure !== defaultRender.exposure}
          onReset={() => setRender({ exposure: defaultRender.exposure })}
          onChange={(value) => setRender({ exposure: value })}
        />
      </section>
      <ExportSection />
      <ShadowSection />
      <EffectSection />
    </>
  );
}
