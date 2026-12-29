import { useState } from "react";
import { Eye, Play, RotateCcw, Star } from "lucide-react";
import {
  applyShotPreset,
  clearTarget,
  focusOnObject,
  lookAtObject,
  lookAtPoint,
  previewMove,
  resetMove,
  setActiveCamera,
  setCamera,
  setDepthOfField,
  setMove,
  setMoveType,
  viewThrough,
} from "../../cinema/actions";
import { canTarget, shotsOfCamera } from "../../cinema/changes";
import {
  DEGREES,
  fieldOfView,
  focalLengthFor,
  sharpRange,
} from "../../cinema/lens";
import {
  getShotPreset,
  shotPresetIds,
  type ShotPresetId,
} from "../../cinema/shotPresets";
import {
  easings,
  moveTypes,
  type CameraData,
  type Easing,
} from "../../cinema/types";
import {
  cameraLimits,
  defaultCamera,
  depthLimits,
  lensPresets,
  moveInfo,
  moveLimits,
  presetIndex,
  sensorLimits,
  sensorPresets,
} from "../../cinema/values";
import type { ObjectId, SceneObject, Vector } from "../../scene/types";
import { useScene } from "../../store/useSceneStore";
import CommandButton from "../controls/CommandButton";
import NumberField from "../controls/NumberField";
import {
  CheckSetting,
  NumberRow,
  NumberSetting,
  SelectSetting,
} from "../controls/settings";
import RatioFields from "./RatioFields";

type Props = { object: SceneObject; camera: CameraData; locked: boolean };

const axes = ["x", "y", "z"] as const;

const easingNames: Record<Easing, string> = {
  linear: "Even speed",
  in: "Slow start",
  out: "Slow end",
  inOut: "Slow start and end",
};

function meters(value: number) {
  return Number.isFinite(value) && value < 1000 ? `${value.toFixed(2)} m` : "far away";
}

function VectorFields({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: Vector;
  disabled: boolean;
  onChange: (value: Vector) => void;
}) {
  return (
    <div className="transform-row" role="group" aria-label={label}>
      <h4>{label}</h4>
      <span />
      {axes.map((axis, index) => (
        <NumberField
          key={axis}
          label={`${label} ${axis.toUpperCase()}`}
          axis={axis}
          value={value[index]}
          step={0.1}
          min={-10_000}
          max={10_000}
          disabled={disabled}
          onChange={(next) => {
            const vector: Vector = [...value];
            vector[index] = next;
            onChange(vector);
          }}
        />
      ))}
    </div>
  );
}

/** Lists the objects that a camera can look at. */
function useTargets(cameraId: ObjectId) {
  const scene = useScene();
  return Object.values(scene.objects)
    .filter(({ id, light }) => !light && canTarget(scene, cameraId, id))
    .map(({ id, name }) => ({ value: id, label: name }));
}

function ViewSection({ object, camera, locked }: Props) {
  const scene = useScene();
  const { id } = object;
  const isMain = scene.film.activeCameraId === id;
  const shots = shotsOfCamera(scene, id);

  return (
    <section className="inspector-section" aria-labelledby="camera-view-title">
      <h3 id="camera-view-title">Camera</h3>
      <div className="button-row">
        <button type="button" className="button" onClick={() => viewThrough(id)}>
          <Eye size={16} aria-hidden="true" />
          Look through
        </button>
        <button
          type="button"
          className="button"
          aria-pressed={isMain}
          disabled={isMain}
          onClick={() => setActiveCamera(id)}
        >
          <Star size={16} aria-hidden="true" />
          {isMain ? "Main camera" : "Make main"}
        </button>
      </div>
      <div className="button-row">
        <CommandButton id="cinema.alignCamera" text="Camera to view" />
        <CommandButton id="cinema.alignView" text="View to camera" />
        <CommandButton id="cinema.lock" text="Lock to view" />
      </div>
      <p className="hint">
        {shots.length === 0
          ? "No shot uses this camera yet."
          : `Used by ${shots.map((index) => scene.film.shots[index].name).join(", ")}.`}
      </p>
      <SelectSetting
        label="Type"
        value={camera.projection}
        disabled={locked}
        options={[
          { value: "perspective", label: "Perspective" },
          { value: "orthographic", label: "Orthographic" },
        ]}
        onChange={(projection) => setCamera(id, { projection })}
      />
      <RatioFields
        label="Aspect ratio"
        value={camera.aspect}
        disabled={locked}
        onChange={(aspect) => aspect && setCamera(id, { aspect })}
      />
    </section>
  );
}

function LensSection({ object, camera, locked }: Props) {
  const { id } = object;
  const { focalLength, sensor, zoom, near, far } = camera;
  const view = fieldOfView(camera);
  const sensorIndex = presetIndex(sensorPresets, sensor);
  const change = (patch: Partial<CameraData>) => setCamera(id, patch);
  const reset = (key: "zoom" | "near" | "far" | "orthoHeight" | "roll") => ({
    isChanged: camera[key] !== defaultCamera[key],
    onReset: () => change({ [key]: defaultCamera[key] }),
  });

  return (
    <section className="inspector-section" aria-labelledby="lens-title">
      <h3 id="lens-title">Lens</h3>
      {camera.projection === "perspective" ? (
        <>
          <div className="lens-grid" role="group" aria-label="Lens presets">
            {lensPresets.map((lens) => (
              <button
                key={lens.focalLength}
                type="button"
                className="button"
                aria-label={`${lens.focalLength} mm, ${lens.name}`}
                aria-pressed={focalLength === lens.focalLength}
                data-tooltip={`${lens.name}. ${lens.hint}`}
                disabled={locked}
                onClick={() => change({ focalLength: lens.focalLength })}
              >
                {lens.focalLength}
              </button>
            ))}
          </div>
          <NumberSetting
            label="Focal length"
            unit="mm"
            value={focalLength}
            min={10}
            max={250}
            step={1}
            limits={cameraLimits.focalLength}
            disabled={locked}
            onChange={(value) => change({ focalLength: value })}
          />
          <NumberSetting
            label="Field of view"
            unit="°, vertical"
            value={view.vertical}
            min={3}
            max={110}
            step={0.5}
            limits={[0.5, 170]}
            disabled={locked}
            onChange={(vertical) => {
              const [low, high] = cameraLimits.focalLength;
              const next = focalLengthFor(vertical, camera);
              change({ focalLength: Math.min(high, Math.max(low, next)) });
            }}
          />
          <p className="hint">
            {view.horizontal.toFixed(1)}° wide. Focal length and field of view
            are the same setting in two units. The sensor and the aspect ratio
            also change the field of view.
          </p>
          <SelectSetting
            label="Sensor"
            value={sensorIndex}
            disabled={locked}
            options={[
              ...sensorPresets.map(({ name }, value) => ({ value, label: name })),
              { value: -1, label: "Custom" },
            ]}
            onChange={(index) => {
              const { width, height } = sensorPresets[index] ?? {
                width: 30,
                height: 20,
              };
              change({ sensor: { width, height } });
            }}
          />
          {sensorIndex === -1 && (
            <NumberRow
              label="Sensor size"
              unit="mm"
              disabled={locked}
              fields={(["width", "height"] as const).map((side) => ({
                label: `Sensor ${side}`,
                value: sensor[side],
                limits: sensorLimits,
                onChange: (value) =>
                  change({ sensor: { ...sensor, [side]: value } }),
              }))}
            />
          )}
        </>
      ) : (
        <NumberSetting
          label="Visible height"
          unit="m"
          value={camera.orthoHeight}
          min={0.2}
          max={30}
          step={0.1}
          limits={cameraLimits.orthoHeight}
          disabled={locked}
          {...reset("orthoHeight")}
          onChange={(orthoHeight) => change({ orthoHeight })}
        />
      )}
      <NumberSetting
        label="Zoom"
        value={zoom}
        min={0.5}
        max={5}
        step={0.05}
        limits={cameraLimits.zoom}
        disabled={locked}
        {...reset("zoom")}
        onChange={(value) => change({ zoom: value })}
      />
      <NumberSetting
        label="Lean"
        unit="°"
        value={camera.roll * DEGREES}
        min={-45}
        max={45}
        step={0.5}
        limits={[-180, 180]}
        disabled={locked}
        {...reset("roll")}
        onChange={(value) => change({ roll: value / DEGREES })}
      />
      <details className="palettes">
        <summary>Clipping distances</summary>
        <p className="hint">
          The camera only draws what is between these distances. This is a
          setting of the computer graphics, not of a real lens. A very small near
          distance can make far surfaces flicker.
        </p>
        <NumberRow
          label="Near and far"
          unit="m"
          disabled={locked}
          fields={[
            {
              label: "Near distance",
              value: near,
              step: 0.01,
              limits: cameraLimits.near,
              onChange: (value) => change({ near: value }),
            },
            {
              label: "Far distance",
              value: far,
              step: 1,
              limits: cameraLimits.far,
              onChange: (value) => change({ far: value }),
            },
          ]}
        />
      </details>
    </section>
  );
}

function TargetSection({ object, camera, locked }: Props) {
  const { id } = object;
  const { target } = camera;
  const targets = useTargets(id);

  return (
    <section className="inspector-section" aria-labelledby="aim-title">
      <h3 id="aim-title">Target</h3>
      <SelectSetting
        label="Looks at"
        value={target.type}
        disabled={locked}
        options={[
          { value: "none", label: "Its own direction" },
          { value: "point", label: "A fixed point" },
          {
            value: "object",
            label: "An object",
            disabled: targets.length === 0,
          },
        ]}
        onChange={(type) => {
          if (type === "none") clearTarget(id);
          if (type === "point") lookAtPoint(id);
          if (type === "object") lookAtObject(id, targets[0].value);
        }}
      />
      {target.type === "none" && (
        <p className="hint">
          Turn the camera with the rotate tool or with Lock to view.
        </p>
      )}
      {target.type === "point" && (
        <VectorFields
          label="Point"
          value={target.point}
          disabled={locked}
          onChange={(point) => setCamera(id, { target: { ...target, point } })}
        />
      )}
      {target.type === "object" && (
        <>
          <SelectSetting
            label="Target object"
            value={target.objectId}
            disabled={locked}
            options={targets}
            onChange={(objectId) => lookAtObject(id, objectId)}
          />
          <VectorFields
            label="Target offset"
            value={target.offset}
            disabled={locked}
            onChange={(offset) => setCamera(id, { target: { ...target, offset } })}
          />
          <CheckSetting
            label="Move along with the target"
            value={camera.follow}
            disabled={locked}
            onChange={(follow) => setCamera(id, { follow })}
          />
          <NumberSetting
            label="Smoothing"
            unit="s"
            value={camera.smoothing}
            max={2}
            step={0.05}
            limits={cameraLimits.smoothing}
            disabled={locked}
            isChanged={camera.smoothing !== 0}
            onReset={() => setCamera(id, { smoothing: 0 })}
            onChange={(smoothing) => setCamera(id, { smoothing })}
          />
          <p className="hint">
            The camera follows the place of the object. Movement of single bones,
            such as a turning head, does not move the target.
          </p>
        </>
      )}
      {target.type !== "none" && (
        <div className="button-row">
          <button
            type="button"
            className="button"
            disabled={locked}
            onClick={() => clearTarget(id)}
          >
            Clear target
          </button>
        </div>
      )}
    </section>
  );
}

function FocusSection({ object, camera, locked }: Props) {
  const { id } = object;
  const { focus, depthOfField, projection } = camera;
  const targets = useTargets(id);
  const { fStop, enabled, maxBlur } = depthOfField;
  const sharp = sharpRange(camera, fStop, camera.focusDistance);

  return (
    <section className="inspector-section" aria-labelledby="focus-title">
      <h3 id="focus-title">Focus</h3>
      <SelectSetting
        label="Focuses on"
        value={focus.mode}
        disabled={locked}
        options={[
          { value: "manual", label: "A distance" },
          {
            value: "target",
            label: "The target",
            disabled: camera.target.type === "none",
          },
          {
            value: "object",
            label: "An object",
            disabled: targets.length === 0,
          },
        ]}
        onChange={(mode) => {
          if (mode === "object") focusOnObject(id, targets[0].value);
          else setCamera(id, { focus: { mode } });
        }}
      />
      {focus.mode === "object" && (
        <>
          <SelectSetting
            label="Focus object"
            value={focus.objectId}
            disabled={locked}
            options={targets}
            onChange={(objectId) => focusOnObject(id, objectId)}
          />
          <VectorFields
            label="Focus offset"
            value={focus.offset}
            disabled={locked}
            onChange={(offset) => setCamera(id, { focus: { ...focus, offset } })}
          />
        </>
      )}
      {focus.mode === "manual" && (
        <NumberSetting
          label="Focus distance"
          unit="m"
          value={camera.focusDistance}
          min={0.1}
          max={20}
          step={0.05}
          limits={cameraLimits.focusDistance}
          disabled={locked}
          onChange={(focusDistance) => setCamera(id, { focusDistance })}
        />
      )}
      {projection === "orthographic" ? (
        <p className="hint">
          Orthographic cameras have no lens, so they have no depth of field.
        </p>
      ) : (
        <>
          <CheckSetting
            label="Depth of field"
            value={enabled}
            disabled={locked}
            onChange={(value) => setDepthOfField(id, { enabled: value })}
          />
          {enabled && (
            <>
              <NumberSetting
                label="Aperture"
                unit="f-number"
                value={fStop}
                min={1}
                max={22}
                step={0.1}
                limits={depthLimits.fStop}
                disabled={locked}
                isChanged={fStop !== defaultCamera.depthOfField.fStop}
                onReset={() =>
                  setDepthOfField(id, { fStop: defaultCamera.depthOfField.fStop })
                }
                onChange={(value) => setDepthOfField(id, { fStop: value })}
              />
              <NumberSetting
                label="Largest blur"
                value={maxBlur}
                max={1}
                limits={depthLimits.maxBlur}
                disabled={locked}
                isChanged={maxBlur !== defaultCamera.depthOfField.maxBlur}
                onReset={() =>
                  setDepthOfField(id, {
                    maxBlur: defaultCamera.depthOfField.maxBlur,
                  })
                }
                onChange={(value) => setDepthOfField(id, { maxBlur: value })}
              />
              <p className="hint">
                {focus.mode === "manual" &&
                  `Sharp from ${meters(sharp.near)} to ${meters(sharp.far)}. `}
                A small f-number blurs more, but it does not change the
                brightness. The amount of blur follows the lens formula. The blur
                itself is made from the finished picture, so it cannot show what
                is hidden behind a blurred edge.
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}

function MoveSection({ object, camera, locked }: Props) {
  const { id } = object;
  const { move } = camera;
  const { uses, hint } = moveInfo[move.type];
  const isUsed = useScene((state) => shotsOfCamera(state, id).length > 0);
  const needsObject = move.type === "tracking" && camera.target.type !== "object";

  return (
    <section className="inspector-section" aria-labelledby="move-title">
      <div className="section-title">
        <h3 id="move-title">Movement</h3>
        <button
          type="button"
          className="button icon-button"
          aria-label="Reset movement"
          data-tooltip="Reset movement"
          disabled={locked || move.type === "static"}
          onClick={() => resetMove(id)}
        >
          <RotateCcw size={16} aria-hidden="true" />
        </button>
      </div>
      <SelectSetting
        label="Movement"
        value={move.type}
        disabled={locked}
        options={moveTypes.map((value) => ({
          value,
          label: moveInfo[value].name,
        }))}
        onChange={(type) => setMoveType(id, type)}
      />
      <p className="hint">{hint}</p>
      {needsObject && (
        <p className="warning-text" role="note">
          Choose an object as the target, so the camera has something to move
          along with. Without one, it only moves sideways.
        </p>
      )}
      {move.type !== "static" && (
        <>
          {uses === "distance" && (
            <NumberSetting
              label="Distance"
              unit="m"
              value={move.distance}
              min={0}
              max={8}
              step={0.05}
              limits={moveLimits.distance}
              disabled={locked}
              onChange={(distance) => setMove(id, { distance })}
            />
          )}
          {uses === "angle" && (
            <NumberSetting
              label="Angle"
              unit="°"
              value={move.angle * DEGREES}
              min={move.type === "orbit" ? -360 : -90}
              max={move.type === "orbit" ? 360 : 90}
              step={1}
              limits={[-3600, 3600]}
              disabled={locked}
              onChange={(value) => setMove(id, { angle: value / DEGREES })}
            />
          )}
          <NumberRow
            label="Start and end"
            unit="s"
            disabled={locked}
            fields={[
              {
                label: "Movement start",
                value: move.start,
                limits: moveLimits.start,
                onChange: (start) => setMove(id, { start }),
              },
              {
                label: "Movement end",
                value: move.start + move.duration,
                limits: [move.start + 0.1, move.start + 3600],
                onChange: (end) => setMove(id, { duration: end - move.start }),
              },
            ]}
          />
          <NumberRow
            label="Duration"
            unit="s"
            disabled={locked}
            fields={[
              {
                label: "Movement duration",
                value: move.duration,
                limits: moveLimits.duration,
                onChange: (duration) => setMove(id, { duration }),
              },
            ]}
          />
          <SelectSetting
            label="Speed"
            value={move.easing}
            disabled={locked}
            options={easings.map((value) => ({
              value,
              label: easingNames[value],
            }))}
            onChange={(easing) => setMove(id, { easing })}
          />
          <div className="button-row">
            <button
              type="button"
              className="button"
              onClick={() => previewMove(id)}
            >
              <Play size={16} aria-hidden="true" />
              Play movement
            </button>
          </div>
          <p className="hint">
            {isUsed
              ? "The time counts from the start of the shot with this camera."
              : "The time counts from the start of the film until a shot uses this camera."}
          </p>
        </>
      )}
    </section>
  );
}

function PresetSection({ object, camera, locked }: Props) {
  const { id } = object;
  const targets = useTargets(id).filter(({ value }) => value !== id);
  const known =
    camera.focus.mode === "object" ? camera.focus.objectId : undefined;
  const [first, setFirst] = useState<string | null>(null);
  const [second, setSecond] = useState("");
  const find = (value?: string | null) =>
    targets.find((item) => item.value === value)?.value;
  const subject = find(first) ?? find(known) ?? targets[0]?.value ?? "";

  function apply(presetId: ShotPresetId) {
    const other = find(second);
    applyShotPreset(
      presetId,
      other && other !== subject ? [subject, other] : [subject],
      id,
    );
  }

  return (
    <section className="inspector-section" aria-labelledby="shot-size-title">
      <h3 id="shot-size-title">Shot presets</h3>
      {targets.length === 0 ? (
        <p className="hint">Add an object for the camera to look at.</p>
      ) : (
        <>
          <SelectSetting
            label="Subject"
            value={subject}
            disabled={locked}
            options={targets}
            onChange={setFirst}
          />
          <SelectSetting
            label="Second subject"
            value={find(second) ?? ""}
            disabled={locked}
            options={[{ value: "", label: "None" }, ...targets]}
            onChange={setSecond}
          />
          <div className="preset-grid">
            {shotPresetIds.map((presetId) => {
              const { name, hint, subjects } = getShotPreset(presetId);
              return (
                <button
                  key={presetId}
                  type="button"
                  className="button"
                  data-tooltip={hint}
                  disabled={locked || (subjects === 2 && !find(second))}
                  onClick={() => apply(presetId)}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <p className="hint">
            Moves this camera and changes its lens. The place comes from the size
            and the front of the subject. It does not check for walls, so look
            through the camera and move it if needed.
          </p>
        </>
      )}
    </section>
  );
}

/** All settings of a cinematic camera. */
export default function CameraSection(props: Props) {
  return (
    <>
      <ViewSection {...props} />
      <LensSection {...props} />
      <TargetSection {...props} />
      <FocusSection {...props} />
      <MoveSection {...props} />
      <PresetSection {...props} />
    </>
  );
}

