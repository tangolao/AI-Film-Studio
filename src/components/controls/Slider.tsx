import type { CSSProperties } from "react";
import { beginPointerGesture } from "../../history/pointerGesture";

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  digits: number;
  disabled?: boolean;
  onChange: (value: number) => void;
};

export default function Slider({
  label,
  value,
  min,
  max,
  step,
  digits,
  disabled,
  onChange,
}: Props) {
  const percent = ((value - min) / (max - min)) * 100;

  return (
    <label className="slider">
      <span>{label}</span>
      <output>{value.toFixed(digits)}</output>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={{ "--to": `${percent}%` } as CSSProperties}
        // One drag is one undo step.
        onPointerDown={() => beginPointerGesture(`Change ${label.toLowerCase()}`)}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  );
}
