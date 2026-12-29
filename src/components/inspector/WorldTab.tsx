import { useState } from "react";
import type { ReactNode } from "react";
import { FolderOpen, RotateCcw } from "lucide-react";
import { chooseHdri } from "../../assets/assetActions";
import {
  applyTimePreset,
  resetWorld,
  setHour,
  setSunShadow,
  setWorld,
  setWorldImage,
  startWorld,
} from "../../lighting/actions";
import { timePresets } from "../../lighting/timeOfDay";
import type { WorldPart, WorldSettings } from "../../lighting/types";
import { useAsset, useAssets, useFileProblem } from "../../store/useAssetStore";
import { useScene } from "../../store/useSceneStore";
import CommandButton from "../controls/CommandButton";
import {
  CheckSetting,
  ColorSetting,
  NumberSetting,
  SelectSetting,
} from "../controls/settings";
import ShadowFields from "./ShadowFields";

/** Shows 18.5 hours as 18:30. */
function clock(hour: number) {
  const minutes = Math.round(hour * 60) % (24 * 60);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function Section({
  part,
  title,
  children,
}: {
  part: WorldPart;
  title: string;
  children: ReactNode;
}) {
  const id = `world-${part}`;
  const label = `Reset ${title.toLowerCase()}`;
  return (
    <section className="inspector-section" aria-labelledby={id}>
      <div className="section-title">
        <h3 id={id}>{title}</h3>
        <button
          type="button"
          className="button icon-button"
          aria-label={label}
          data-tooltip={label}
          onClick={() => resetWorld(part)}
        >
          <RotateCcw size={16} aria-hidden="true" />
        </button>
      </div>
      {children}
    </section>
  );
}

/** Resets one value of a part to the start of this kind of scene. */
function resetOf<Part extends WorldPart, Key extends keyof WorldSettings[Part]>(
  world: WorldSettings & { preset: string },
  part: Part,
  key: Key,
) {
  const start = startWorld(world.preset)[part][key];
  return {
    isChanged: world[part][key] !== start,
    onReset: () =>
      setWorld(part, { [key]: start } as unknown as Partial<
        WorldSettings[Part]
      >),
  };
}

function TimeSection() {
  const hour = useScene((state) => state.environment.hour);
  return (
    <section className="inspector-section" aria-labelledby="world-time">
      <h3 id="world-time">Time of day</h3>
      <div className="preset-grid">
        {timePresets.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            className="button"
            onClick={() => applyTimePreset(id, name)}
          >
            {name}
          </button>
        ))}
      </div>
      <NumberSetting
        label="Hour"
        unit={hour === null ? "not used" : clock(hour)}
        value={hour ?? 12}
        max={24}
        step={0.25}
        onChange={setHour}
      />
      <p className="hint">
        Moods made by eye, not a calculation of the real sky. You can change all
        values below afterwards.
      </p>
    </section>
  );
}

function ImageField() {
  const image = useScene((state) => state.environment.image);
  const asset = useAsset(image);
  const problem = useFileProblem(asset);
  const records = useAssets((state) => state.records);
  const [isBusy, setBusy] = useState(false);
  const images = Object.values(records).filter((item) => item.type === "hdri");
  const isUnknown = image !== null && !(image in records);

  async function choose() {
    setBusy(true);
    try {
      const chosen = await chooseHdri();
      if (chosen) setWorldImage(chosen.id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SelectSetting
        label="HDR image"
        value={image ?? ""}
        options={[
          { value: "", label: "None" },
          ...images.map(({ id, name }) => ({ value: id, label: name })),
          ...(isUnknown
            ? [{ value: image, label: asset?.name ?? "Missing image" }]
            : []),
        ]}
        onChange={(id) => setWorldImage(id || null)}
      />
      {image && (problem || !asset) && (
        <p className="problem-text" role="alert">
          The file of this HDR image is {problem ?? "missing"}. The scene shows
          its background color until you import the file again.
        </p>
      )}
      <div className="button-row">
        <button
          type="button"
          className="button"
          disabled={isBusy}
          onClick={() => void choose()}
        >
          <FolderOpen size={16} aria-hidden="true" />
          Import HDR or EXR
        </button>
      </div>
    </>
  );
}

/** Everything around the scene: sky, sun, reflections, and fog. */
export default function WorldTab() {
  const world = useScene((state) => state.environment);
  const { background, sky, ambient, sun, reflections, fog, image } = world;
  const usesSky = background.mode === "sky" || reflections.source === "sky";

  return (
    <>
      <TimeSection />

      <Section part="background" title="Background">
        <SelectSetting
          label="Shows"
          value={background.mode}
          options={[
            { value: "color", label: "One color" },
            { value: "sky", label: "Sky" },
            { value: "image", label: "HDR image", disabled: !image },
            { value: "none", label: "Nothing" },
          ]}
          onChange={(mode) => setWorld("background", { mode })}
        />
        {(background.mode === "color" || background.mode === "image") && (
          <ColorSetting
            label="Color"
            value={background.color}
            {...resetOf(world, "background", "color")}
            onChange={(color) => setWorld("background", { color })}
          />
        )}
        {(background.mode === "sky" || background.mode === "image") && (
          <>
            <NumberSetting
              label="Background brightness"
              value={background.intensity}
              max={3}
              limits={[0, 20]}
              {...resetOf(world, "background", "intensity")}
              onChange={(intensity) => setWorld("background", { intensity })}
            />
            <NumberSetting
              label="Blur"
              value={background.blur}
              max={1}
              {...resetOf(world, "background", "blur")}
              onChange={(blur) => setWorld("background", { blur })}
            />
          </>
        )}
        {background.mode === "none" && (
          <p className="hint">
            Exported images have a clear background. The 3D view shows checks.
          </p>
        )}
      </Section>

      <Section part="sky" title="Sky colors">
        {!usesSky && (
          <p className="hint">
            Choose Sky as the background or for reflections to see these colors.
          </p>
        )}
        {(["top", "horizon", "ground"] as const).map((key) => (
          <ColorSetting
            key={key}
            label={key[0].toUpperCase() + key.slice(1)}
            value={sky[key]}
            {...resetOf(world, "sky", key)}
            onChange={(value) => setWorld("sky", { [key]: value })}
          />
        ))}
        <NumberSetting
          label="Glow around the sun"
          value={sky.glow}
          max={2}
          limits={[0, 5]}
          {...resetOf(world, "sky", "glow")}
          onChange={(glow) => setWorld("sky", { glow })}
        />
      </Section>

      <Section part="sun" title="Sun or moon">
        <CheckSetting
          label="Sun is on"
          value={sun.enabled}
          onChange={(enabled) => setWorld("sun", { enabled })}
        />
        <ColorSetting
          label="Sun color"
          value={sun.color}
          disabled={!sun.enabled}
          {...resetOf(world, "sun", "color")}
          onChange={(color) => setWorld("sun", { color })}
        />
        <NumberSetting
          label="Sun brightness"
          value={sun.intensity}
          max={8}
          step={0.05}
          limits={[0, 100]}
          disabled={!sun.enabled}
          {...resetOf(world, "sun", "intensity")}
          onChange={(intensity) => setWorld("sun", { intensity })}
        />
        <NumberSetting
          label="Direction"
          unit="°"
          value={sun.azimuth}
          max={360}
          step={1}
          limits={[-360, 360]}
          disabled={!sun.enabled}
          {...resetOf(world, "sun", "azimuth")}
          onChange={(azimuth) => setWorld("sun", { azimuth })}
        />
        <NumberSetting
          label="Height"
          unit="°"
          value={sun.elevation}
          min={-10}
          max={90}
          step={0.5}
          limits={[-90, 90]}
          disabled={!sun.enabled}
          {...resetOf(world, "sun", "elevation")}
          onChange={(elevation) => setWorld("sun", { elevation })}
        />
        <ShadowFields
          shadow={sun.shadow}
          type="directional"
          disabled={!sun.enabled}
          onChange={setSunShadow}
        />
      </Section>

      <Section part="ambient" title="Ambient light">
        <ColorSetting
          label="From above"
          value={ambient.color}
          {...resetOf(world, "ambient", "color")}
          onChange={(color) => setWorld("ambient", { color })}
        />
        <ColorSetting
          label="From below"
          value={ambient.groundColor}
          {...resetOf(world, "ambient", "groundColor")}
          onChange={(groundColor) => setWorld("ambient", { groundColor })}
        />
        <NumberSetting
          label="Ambient brightness"
          value={ambient.intensity}
          max={4}
          limits={[0, 100]}
          {...resetOf(world, "ambient", "intensity")}
          onChange={(intensity) => setWorld("ambient", { intensity })}
        />
      </Section>

      <Section part="reflections" title="Environment light">
        <SelectSetting
          label="Reflections"
          value={reflections.source}
          options={[
            { value: "none", label: "None" },
            { value: "sky", label: "Sky colors" },
            { value: "studio", label: "Photo studio" },
            { value: "room", label: "Warm room" },
            { value: "neutral", label: "Neutral gray" },
            { value: "image", label: "HDR image", disabled: !image },
          ]}
          onChange={(source) => setWorld("reflections", { source })}
        />
        {reflections.source !== "none" && (
          <>
            <NumberSetting
              label="Reflection brightness"
              value={reflections.intensity}
              max={3}
              limits={[0, 20]}
              {...resetOf(world, "reflections", "intensity")}
              onChange={(intensity) => setWorld("reflections", { intensity })}
            />
            {reflections.source !== "sky" && (
              <NumberSetting
                label="Rotation"
                unit="°"
                value={reflections.rotation}
                min={-180}
                max={180}
                step={1}
                limits={[-360, 360]}
                {...resetOf(world, "reflections", "rotation")}
                onChange={(rotation) => setWorld("reflections", { rotation })}
              />
            )}
          </>
        )}
        <ImageField />
        <p className="hint">
          Lights standard and physical materials from all sides and shows in
          metal and glass. Objects of the scene do not appear in reflections.
        </p>
      </Section>

      <Section part="fog" title="Fog">
        <SelectSetting
          label="Fog"
          value={fog.mode}
          options={[
            { value: "none", label: "None" },
            { value: "linear", label: "Linear" },
            { value: "exponential", label: "Exponential" },
          ]}
          onChange={(mode) => setWorld("fog", { mode })}
        />
        {fog.mode !== "none" && (
          <ColorSetting
            label="Fog color"
            value={fog.color}
            {...resetOf(world, "fog", "color")}
            onChange={(color) => setWorld("fog", { color })}
          />
        )}
        {fog.mode === "linear" && (
          <>
            <NumberSetting
              label="Starts at"
              unit="m"
              value={fog.near}
              max={60}
              step={0.5}
              limits={[0, 10_000]}
              {...resetOf(world, "fog", "near")}
              onChange={(near) => setWorld("fog", { near })}
            />
            <NumberSetting
              label="Full at"
              unit="m"
              value={fog.far}
              min={1}
              max={200}
              step={0.5}
              limits={[0.01, 100_000]}
              {...resetOf(world, "fog", "far")}
              onChange={(far) => setWorld("fog", { far })}
            />
          </>
        )}
        {fog.mode === "exponential" && (
          <NumberSetting
            label="Density"
            value={fog.density}
            max={0.3}
            step={0.001}
            limits={[0, 10]}
            {...resetOf(world, "fog", "density")}
            onChange={(density) => setWorld("fog", { density })}
          />
        )}
        {fog.mode !== "none" && (
          <p className="hint">
            Fog does not cover the sky or the background. Views from the front,
            the sides, and the top have no fog.
          </p>
        )}
      </Section>

      <section className="inspector-section" aria-labelledby="world-presets">
        <h3 id="world-presets">Complete lighting</h3>
        <div className="button-row">
          <CommandButton id="lighting.studio" text="Lighting presets" />
          <CommandButton id="lighting.save" text="Save" />
        </div>
      </section>
    </>
  );
}
