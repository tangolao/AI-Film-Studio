import { useRef } from "react";
import type { PointerEvent } from "react";
import { beginPointerGesture } from "../../history/pointerGesture";
import { useNumberInput } from "./useNumberInput";

type Props = {
  label: string;
  axis: "x" | "y" | "z";
  value: number;
  step: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
};

export default function NumberField({
  label,
  axis,
  value,
  step,
  min,
  max,
  disabled,
  onChange,
}: Props) {
  const { limit, inputProps } = useNumberInput({
    value,
    min,
    max,
    step,
    onChange,
  });
  const drag = useRef<{ x: number; value: number } | null>(null);

  function startDrag(event: PointerEvent<HTMLSpanElement>) {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    beginPointerGesture(`Change ${label.toLowerCase()}`);
    drag.current = { x: event.clientX, value };
  }

  function moveDrag(event: PointerEvent<HTMLSpanElement>) {
    if (!drag.current) return;
    const distance = Math.round((event.clientX - drag.current.x) / 3);
    onChange(limit(drag.current.value + distance * step));
  }

  return (
    <div className="number-field" data-axis={axis}>
      {/* Drag the letter to change the value. */}
      <span
        aria-hidden="true"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        {axis.toUpperCase()}
      </span>
      <input {...inputProps} aria-label={label} disabled={disabled} />
    </div>
  );
}
