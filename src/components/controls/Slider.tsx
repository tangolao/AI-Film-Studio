import type { CSSProperties } from "react";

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
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  );
}
