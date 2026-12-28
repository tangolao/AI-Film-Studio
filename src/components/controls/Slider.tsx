import type { CSSProperties } from "react";

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  digits: number;
  disabled?: boolean;
  axis?: "x" | "y" | "z";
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
  axis,
  onChange,
}: Props) {
  const percent = (point: number) =>
    Math.min(100, Math.max(0, ((point - min) / (max - min)) * 100));
  // Sliders with negative values fill from zero, not from the left edge.
  const origin = percent(Math.max(min, 0));
  const position = percent(value);

  return (
    <label className="slider" data-axis={axis}>
      <span>{label}</span>
      <output>{value.toFixed(digits)}</output>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={
          {
            "--from": `${Math.min(origin, position)}%`,
            "--to": `${Math.max(origin, position)}%`,
          } as CSSProperties
        }
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  );
}
