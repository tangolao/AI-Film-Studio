import { Crosshair, MapPin, Navigation, Undo2 } from "lucide-react";
import { easings } from "../../../cinema/types";
import {
  captureMotionPose,
  editMotionEnd,
  facePathAtEnd,
  patchClip,
} from "../../../sequence/actions";
import { motionDistance, motionHints, motionSpeed } from "../../../sequence/problems";
import {
  facings,
  type MotionClip,
  type MotionPose,
  type Track,
} from "../../../sequence/types";
import { sequenceLimits } from "../../../sequence/values";
import type { Vector } from "../../../scene/types";
import { useScene } from "../../../store/useSceneStore";
import { useSequenceView } from "../../../store/useSequenceView";
import NumberField from "../../controls/NumberField";
import { SelectSetting } from "../../controls/settings";
import { easingOptions, facingOptions } from "./options";
import TimeField from "./TimeField";

const DEGREES = 180 / Math.PI;
const axes = ["x", "y", "z"] as const;
type End = "from" | "to";

function PoseFields({
  clip,
  end,
  disabled,
}: {
  clip: MotionClip;
  end: End;
  disabled: boolean;
}) {
  const { id } = clip;
  const pose = clip[end];
  const name = end === "from" ? "Start" : "End";
  const isEditing = useSequenceView(
    ({ handle }) => handle?.clipId === id && handle.end === end,
  );

  function change(key: keyof MotionPose, index: number, value: number) {
    const next: Vector = [...pose[key]];
    next[index] = value;
    patchClip(
      id,
      { [end]: { ...pose, [key]: next } },
      `Change ${name.toLowerCase()} ${key}`,
      `${end}.${key}.${index}`,
    );
  }

  return (
    <div className="pose-fields" role="group" aria-label={`${name} of the movement`}>
      <div className="section-title">
        <h4>{name}</h4>
        <button
          type="button"
          className="row-button"
          aria-pressed={isEditing}
          aria-label={`Move the ${name.toLowerCase()} in the 3D view`}
          data-tooltip="Move in the 3D view"
          disabled={disabled}
          onClick={() => editMotionEnd(isEditing ? null : { clipId: id, end })}
        >
          <Crosshair size={13} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="row-button"
          aria-label={`Use the place at the playhead as ${name.toLowerCase()}`}
          data-tooltip="Use the place at the playhead"
          disabled={disabled}
          onClick={() => captureMotionPose(id, end, "playhead")}
        >
          <MapPin size={13} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="row-button"
          aria-label={`Use the own place of the object as ${name.toLowerCase()}`}
          data-tooltip="Use the place without the timeline"
          disabled={disabled}
          onClick={() => captureMotionPose(id, end, "scene")}
        >
          <Undo2 size={13} aria-hidden="true" />
        </button>
      </div>
      {(["position", "rotation"] as const).map((key) => (
        <div key={key} className="transform-row" role="group" aria-label={`${name} ${key}`}>
          <h4>{key === "position" ? "Position" : "Rotation"}</h4>
          <span />
          {axes.map((axis, index) => (
            <NumberField
              key={axis}
              label={`${name} ${key} ${axis.toUpperCase()}`}
              axis={axis}
              value={pose[key][index] * (key === "rotation" ? DEGREES : 1)}
              step={key === "rotation" ? 1 : 0.1}
              min={key === "rotation" ? -36_000 : sequenceLimits.position[0]}
              max={key === "rotation" ? 36_000 : sequenceLimits.position[1]}
              disabled={disabled}
              onChange={(value) =>
                change(key, index, key === "rotation" ? value / DEGREES : value)
              }
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export default function MotionFields({
  track,
  clip,
}: {
  track: Track;
  clip: MotionClip;
}) {
  const { id, facing, easing, turnIn, turnOut, length } = clip;
  const scene = useScene();
  const { fps } = scene.sequence;
  const parentId = scene.objects[track.objectId ?? ""]?.parentId;
  const parent = parentId ? scene.objects[parentId]?.name : null;
  const disabled = track.locked;
  const distance = motionDistance(clip);

  return (
    <>
      <PoseFields clip={clip} end="from" disabled={disabled} />
      <button
        type="button"
        className="button"
        disabled={disabled}
        onClick={() => captureMotionPose(id, "from", "previous")}
      >
        Start at the last end
      </button>
      <PoseFields clip={clip} end="to" disabled={disabled} />
      <p className="hint">
        {parent
          ? `Positions are in the space of the parent, ${parent}.`
          : "The object has no parent, so positions are in the space of the world."}
      </p>
      <SelectSetting
        label="Speed"
        value={easing}
        options={easings.map((value) => ({ value, label: easingOptions[value] }))}
        disabled={disabled}
        onChange={(value) => patchClip(id, { easing: value }, "Change easing")}
      />
      <SelectSetting
        label="Direction"
        value={facing}
        options={facings.map((value) => ({ value, label: facingOptions[value] }))}
        disabled={disabled}
        onChange={(value) => patchClip(id, { facing: value }, "Change direction")}
      />
      {facing === "path" && (
        <>
          <TimeField
            label="Turn in"
            value={turnIn}
            max={length}
            disabled={disabled}
            onChange={(value) => patchClip(id, { turnIn: value }, "Change turn", "in")}
          />
          <TimeField
            label="Turn out"
            value={turnOut}
            max={length}
            disabled={disabled}
            onChange={(value) => patchClip(id, { turnOut: value }, "Change turn", "out")}
          />
          <button
            type="button"
            className="button"
            disabled={disabled}
            onClick={() => facePathAtEnd(id)}
          >
            <Navigation size={16} aria-hidden="true" />
            End in the walking direction
          </button>
        </>
      )}
      <p className="object-type">
        {distance.toFixed(2)} m, {motionSpeed(clip, fps).toFixed(2)} m/s on average
      </p>
      {motionHints(scene, track, clip).map((text) => (
        <p key={text} className="hint">
          {text}
        </p>
      ))}
    </>
  );
}
