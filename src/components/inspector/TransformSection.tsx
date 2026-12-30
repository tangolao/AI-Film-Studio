import { RotateCcw } from "lucide-react";
import { resetTransforms, setTransformValue } from "../../scene/actions";
import { defaultTransform } from "../../scene/factory";
import { MIN_SCALE } from "../../scene/matrices";
import type { SceneObject, TransformKey, Vector } from "../../scene/types";
import { useIsMoved } from "../../sequence/useIsMoved";
import CommandButton from "../controls/CommandButton";
import NumberField from "../controls/NumberField";

const axes = ["x", "y", "z"] as const;

type Row = {
  key: TransformKey;
  label: string;
  step: number;
  min: number;
  max: number;
  /** Turns the scene value into the shown value. */
  factor: number;
};

const rows: Row[] = [
  {
    key: "position",
    label: "Position",
    step: 0.1,
    min: -10_000,
    max: 10_000,
    factor: 1,
  },
  {
    key: "rotation",
    label: "Rotation",
    step: 1,
    min: -36_000,
    max: 36_000,
    // The scene uses radians, but people read degrees.
    factor: 180 / Math.PI,
  },
  {
    key: "scale",
    label: "Scale",
    step: 0.1,
    min: MIN_SCALE,
    max: 1000,
    factor: 1,
  },
];

type Props = { object: SceneObject; locked: boolean };

function TransformRow({
  object,
  locked,
  row: { key, label, step, min, max, factor },
}: Props & { row: Row }) {
  const vector = object.transform[key];
  const resetLabel = `Reset ${label.toLowerCase()}`;
  const isDefault = vector.every(
    (value, index) => value === defaultTransform[key][index],
  );

  return (
    <div className="transform-row" role="group" aria-label={label}>
      <h4>{label}</h4>
      <button
        type="button"
        className="row-button"
        aria-label={resetLabel}
        data-tooltip={resetLabel}
        disabled={locked || isDefault}
        onClick={() => resetTransforms(key)}
      >
        <RotateCcw size={13} aria-hidden="true" />
      </button>
      {axes.map((axis, index) => (
        <NumberField
          key={axis}
          label={`${label} ${axis.toUpperCase()}`}
          axis={axis}
          value={vector[index] * factor}
          step={step}
          min={min}
          max={max}
          disabled={locked}
          onChange={(value) => {
            const next: Vector = [...vector];
            next[index] = value / factor;
            setTransformValue(object.id, key, next);
          }}
        />
      ))}
    </div>
  );
}

export default function TransformSection({ object, locked }: Props) {
  const isMoved = useIsMoved(object.id);
  return (
    <section className="inspector-section" aria-labelledby="transform-title">
      <div className="section-title">
        <h3 id="transform-title">Transform</h3>
        <CommandButton id="object.reset" />
      </div>
      {isMoved && (
        <p className="hint">
          The timeline moves this object now. These values are its place without
          the timeline. Select the motion clip to change the movement.
        </p>
      )}
      {rows.map((row) => (
        <TransformRow
          // A new object must not keep the text of the last one.
          key={`${object.id}-${row.key}`}
          object={object}
          locked={locked}
          row={row}
        />
      ))}
    </section>
  );
}
