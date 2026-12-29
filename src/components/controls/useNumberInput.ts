import { useState } from "react";
import type { KeyboardEvent } from "react";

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

type Options = {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
};

/**
 * The behavior of a text input for numbers. It saves on Enter or when focus
 * leaves, Escape brings the old value back, and the arrow keys change it.
 */
export function useNumberInput({ value, min, max, step, onChange }: Options) {
  // The text while the user types. Null shows the current value.
  const [draft, setDraft] = useState<string | null>(null);
  const isInvalid = draft !== null && parse(draft) === null;
  const limit = (next: number) => Math.min(max, Math.max(min, next));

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

  return {
    limit,
    inputProps: {
      type: "text" as const,
      inputMode: "decimal" as const,
      autoComplete: "off",
      "aria-invalid": isInvalid || undefined,
      "data-draft": draft === null ? "none" : "editing",
      value: draft ?? format(value),
      onFocus: (event: { currentTarget: HTMLInputElement }) =>
        event.currentTarget.select(),
      onChange: (event: { target: HTMLInputElement }) =>
        setDraft(event.target.value),
      onBlur: commit,
      onKeyDown: handleKeys,
    },
  };
}
