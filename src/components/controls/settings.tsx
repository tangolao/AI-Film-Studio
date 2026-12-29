import type { CSSProperties, ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { beginPointerGesture } from "../../history/pointerGesture";
import TextField from "./TextField";
import { useNumberInput } from "./useNumberInput";

/* Rows for the settings of lights, the world, and the final image. */

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

type Common = {
  label: string;
  disabled?: boolean;
  /** Brings back the start value. Without it, the row has no reset button. */
  onReset?: () => void;
  isChanged?: boolean;
};

function Row({
  label,
  disabled,
  onReset,
  isChanged,
  children,
}: Common & { children: ReactNode }) {
  if (!onReset) return <div className="setting">{children}</div>;
  const text = `Reset ${label.toLowerCase()}`;
  return (
    <div className="setting material-field">
      {children}
      <button
        type="button"
        className="row-button"
        aria-label={text}
        data-tooltip={text}
        disabled={disabled || !isChanged}
        onClick={onReset}
      >
        <RotateCcw size={13} aria-hidden="true" />
      </button>
    </div>
  );
}

type NumberProps = Common & {
  value: number;
  /** The range of the slider. The number field can allow more. */
  min?: number;
  max: number;
  step?: number;
  limits?: readonly [number, number];
  unit?: string;
  onChange: (value: number) => void;
};

/** A slider together with a field for the exact number. */
export function NumberSetting({
  value,
  min = 0,
  max,
  step = 0.01,
  limits = [min, max],
  unit,
  onChange,
  ...common
}: NumberProps) {
  const { label, disabled } = common;
  const { inputProps } = useNumberInput({
    value,
    min: limits[0],
    max: limits[1],
    step,
    onChange,
  });
  const percent = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

  return (
    <Row {...common}>
      <div className="slider value-row">
        <span>
          {label}
          {unit && <small> {unit}</small>}
        </span>
        <input
          {...inputProps}
          className="value-input"
          aria-label={`${label} value`}
          disabled={disabled}
        />
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          style={{ "--to": `${percent}%` } as CSSProperties}
          // One drag is one undo step.
          onPointerDown={() =>
            beginPointerGesture(`Change ${label.toLowerCase()}`)
          }
          onChange={(event) => onChange(event.target.valueAsNumber)}
        />
      </div>
    </Row>
  );
}

export function ColorSetting({
  value,
  onChange,
  ...common
}: Common & { value: string; onChange: (value: string) => void }) {
  const { label, disabled } = common;
  return (
    <Row {...common}>
      <div className="color-row">
        <span>{label}</span>
        <input
          type="color"
          aria-label={label}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
        <TextField
          label={`${label} code`}
          value={value}
          disabled={disabled}
          isValid={(text) => HEX_COLOR.test(text.trim())}
          onCommit={(text) => onChange(text.trim().toLowerCase())}
        />
      </div>
    </Row>
  );
}

export function CheckSetting({
  value,
  onChange,
  ...common
}: Common & { value: boolean; onChange: (value: boolean) => void }) {
  return (
    <Row {...common}>
      <label className="check-row">
        <input
          type="checkbox"
          checked={value}
          disabled={common.disabled}
          onChange={(event) => onChange(event.target.checked)}
        />
        {common.label}
      </label>
    </Row>
  );
}

export function SelectSetting<T extends string | number>({
  value,
  options,
  onChange,
  ...common
}: Common & {
  value: T;
  options: readonly { value: T; label: string; disabled?: boolean }[];
  onChange: (value: T) => void;
}) {
  return (
    <Row {...common}>
      <label className="select-row">
        <span>{common.label}</span>
        <select
          value={value}
          disabled={common.disabled}
          onChange={(event) => {
            const next = options.find(
              (option) => String(option.value) === event.target.value,
            );
            if (next) onChange(next.value);
          }}
        >
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              disabled={option.disabled}
            >
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </Row>
  );
}

/** A label with one or two exact numbers. */
export function NumberRow({
  label,
  unit,
  fields,
  disabled,
}: {
  label: string;
  unit?: string;
  fields: {
    label: string;
    value: number;
    limits: readonly [number, number];
    step?: number;
    disabled?: boolean;
    onChange: (value: number) => void;
  }[];
  disabled?: boolean;
}) {
  return (
    <div className={`number-row ${fields.length > 1 ? "is-pair" : ""}`}>
      <span>
        {label}
        {unit && <small> {unit}</small>}
      </span>
      {fields.map((field) => (
        <NumberInput
          key={field.label}
          {...field}
          disabled={disabled || field.disabled}
        />
      ))}
    </div>
  );
}

function NumberInput({
  label,
  value,
  limits,
  step = 0.1,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  limits: readonly [number, number];
  step?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const { inputProps } = useNumberInput({
    value,
    min: limits[0],
    max: limits[1],
    step,
    onChange,
  });
  return (
    <input
      {...inputProps}
      className="text-field"
      aria-label={label}
      disabled={disabled}
    />
  );
}
