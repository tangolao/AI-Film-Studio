import { useEffect, useRef, useState } from "react";

type Props = {
  label: string;
  value: string;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Returns true when the text can be saved. */
  isValid?: (text: string) => boolean;
  onCommit: (text: string) => void;
  onClose?: () => void;
};

/** Saves on Enter or when focus leaves. Escape brings the old text back. */
export default function TextField({
  label,
  value,
  disabled,
  autoFocus,
  isValid = (text) => text.trim() !== "",
  onCommit,
  onClose,
}: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const isCancelled = useRef(false);
  const [draft, setDraft] = useState<string | null>(null);
  const isInvalid = draft !== null && !isValid(draft);

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  function commit() {
    // Closing the field after Escape also removes focus. Do not save then.
    if (isCancelled.current) return;
    if (draft !== null && !isInvalid && draft !== value) onCommit(draft);
    setDraft(null);
    onClose?.();
  }

  return (
    <input
      ref={ref}
      type="text"
      className="text-field"
      autoComplete="off"
      spellCheck={false}
      aria-label={label}
      aria-invalid={isInvalid || undefined}
      data-draft={draft === null ? "none" : "editing"}
      value={draft ?? value}
      disabled={disabled}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        // Keep the keys away from the object tree around this field.
        if (!event.metaKey && !event.ctrlKey) event.stopPropagation();
        if (event.key === "Enter") commit();
        if (event.key === "Escape") {
          setDraft(null);
          if (onClose) isCancelled.current = true;
          onClose?.();
        }
      }}
    />
  );
}
