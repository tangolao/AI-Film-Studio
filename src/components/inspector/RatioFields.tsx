import type { Size } from "../../cinema/types";
import { aspectPresets, presetIndex } from "../../cinema/values";
import { NumberRow, SelectSetting } from "../controls/settings";

/** Chooses the shape of a picture. */
export default function RatioFields({
  label,
  value,
  disabled,
  emptyLabel,
  onChange,
}: {
  label: string;
  value: Size | null;
  disabled?: boolean;
  /** Adds a choice without a fixed shape. */
  emptyLabel?: string;
  onChange: (value: Size | null) => void;
}) {
  const index = value ? presetIndex(aspectPresets, value) : -2;
  const setSide = (side: keyof Size) => ({
    value: value?.[side] ?? 1,
    limits: [0.1, 100] as const,
    onChange: (next: number) => {
      if (!value) return;
      const size = { ...value, [side]: next };
      const ratio = size.width / size.height;
      // Keep shapes that a picture can still have.
      if (ratio >= 0.1 && ratio <= 10) onChange(size);
    },
  });
  return (
    <>
      <SelectSetting
        label={label}
        value={index}
        disabled={disabled}
        options={[
          ...(emptyLabel ? [{ value: -2, label: emptyLabel }] : []),
          ...aspectPresets.map(({ name }, place) => ({ value: place, label: name })),
          { value: -1, label: "Custom" },
        ]}
        onChange={(next) => {
          if (next === -2) onChange(null);
          else if (next === -1) onChange({ width: 1.85, height: 1 });
          else {
            const { width, height } = aspectPresets[next];
            onChange({ width, height });
          }
        }}
      />
      {index === -1 && (
        <NumberRow
          label="Custom ratio"
          disabled={disabled}
          fields={[
            { label: "Ratio width", ...setSide("width") },
            { label: "Ratio height", ...setSide("height") },
          ]}
        />
      )}
    </>
  );
}
