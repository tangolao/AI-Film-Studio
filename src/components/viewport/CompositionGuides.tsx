import type { Guide } from "../../store/useEditorStore";

/** A line as x1, y1, x2, y2 in parts of the picture. */
type GuideLine = [number, number, number, number];

const across = (...places: number[]): GuideLine[] =>
  places.flatMap((at): GuideLine[] => [
    [at, 0, at, 1],
    [0, at, 1, at],
  ]);

/** The smaller part of a line that is cut at the golden ratio. */
const GOLDEN = 0.382;

const lines: Partial<Record<Guide, GuideLine[]>> = {
  thirds: across(1 / 3, 2 / 3),
  golden: across(GOLDEN, 1 - GOLDEN),
  grid: across(0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875),
  diagonal: [
    [0, 0, 1, 1],
    [0, 1, 1, 0],
  ],
  cross: [
    [0.46, 0.5, 0.54, 0.5],
    [0.5, 0.46, 0.5, 0.54],
  ],
};

/** The empty border on each side, after SMPTE ST 2046-1. */
const borders: Partial<Record<Guide, { border: number; label: string }>> = {
  action: { border: 0.035, label: "Action safe" },
  title: { border: 0.05, label: "Title safe" },
};

/**
 * Lines over the picture. They are part of the page and not of the 3D scene, so
 * they can never be in an exported image.
 */
export default function CompositionGuides({ guides }: { guides: Guide[] }) {
  if (guides.length === 0) return null;
  return (
    <div className="guides" aria-hidden="true">
      <svg viewBox="0 0 1 1" preserveAspectRatio="none">
        {/* The dark line keeps the white one visible on a bright picture. */}
        {["guide-shadow", "guide-line"].map((className) => (
          <g key={className} className={className}>
            {guides.flatMap((guide) =>
              (lines[guide] ?? []).map(([x1, y1, x2, y2]) => (
                <line
                  key={`${guide}-${x1}-${y1}-${x2}`}
                  {...{ x1, y1, x2, y2 }}
                />
              )),
            )}
          </g>
        ))}
      </svg>
      {guides.map((guide) => {
        const safe = borders[guide];
        return (
          safe && (
            <div
              key={guide}
              className="safe-area"
              style={{ inset: `${safe.border * 100}%` }}
            >
              <span>{safe.label}</span>
            </div>
          )
        );
      })}
    </div>
  );
}
