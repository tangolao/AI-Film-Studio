import { useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { beginPointerGesture } from "../../history/pointerGesture";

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

/** Shows two decimals, or four for small values. The scene keeps all of them. */
function format(value: number) {
  const digits = Math.abs(value) < 0.1 ? 10_000 : 100;
  // Adding zero turns -0 into 0.
  return String(Math.round(value * digits) / digits + 0);
}

/** Reads a number. A comma also works as the decimal separator. */
function parse(text: string) {
  const clean = text.trim().replace(",", ".");
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) : null;
}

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
  // The text while the user types. Null shows the current value.
  const [draft, setDraft] = useState<string | null>(null);
  const drag = useRef<{ x: number; value: number } | null>(null);
  const isInvalid = draft !== null && parse(draft) === null;

  function limit(next: number) {
    return Math.min(max, Math.max(min, next));
  }

  function commit() {
    const next = draft === null ? null : parse(draft);
    setDraft(null);
    // Keep the exact value when the text did not change.
    if (next !== null && draft !== format(value)) onChange(limit(next));
  }

  function handleKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      commit();
    } else if (event.key === "Escape") {
      setDraft(null);
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      const size = event.shiftKey ? step * 10 : step;
      const change = event.key === "ArrowUp" ? size : -size;
      const current = draft === null ? value : (parse(draft) ?? value);
      setDraft(null);
      onChange(limit(current + change));
    }
  }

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
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        aria-invalid={isInvalid || undefined}
        data-draft={draft === null ? "none" : "editing"}
        value={draft ?? format(value)}
        disabled={disabled}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={handleKeys}
      />
    </div>
  );
}
