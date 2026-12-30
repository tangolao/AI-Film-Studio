import type { CSSProperties } from "react";
import { markerMenu, rulerMenu } from "../../commands/timelineMenus";
import { rulerStep } from "../../sequence/rows";
import {
  filmFrames,
  formatTimecode,
  frameAt,
} from "../../sequence/time";
import type { Marker } from "../../sequence/types";
import { categoryNames } from "../../sequence/values";
import { usePlayback } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { timelineRuntime, useSequenceView } from "../../store/useSequenceView";
import { contextMenu } from "../../utils/contextMenu";
import { dragMarker, dragPlayhead, dragRange } from "./drag";

/** Short labels: seconds where possible, and frames between them. */
function labelOf(frame: number, fps: number) {
  const seconds = Math.floor(frame / fps);
  const rest = frame % fps;
  const minutes = Math.floor(seconds / 60);
  const time =
    minutes > 0
      ? `${minutes}:${String(seconds % 60).padStart(2, "0")}`
      : `${seconds}s`;
  return rest === 0 ? time : `${time} +${rest}`;
}

/** The slider that moves the playhead. Only this part follows playback. */
function Scrubber() {
  const fps = useScene((state) => state.sequence.fps);
  const length = useScene(filmFrames);
  const frame = usePlayback((state) => frameAt(state.time, fps));

  return (
    <div
      className="scrubber"
      role="slider"
      tabIndex={0}
      aria-label="Playhead"
      aria-valuemin={0}
      aria-valuemax={length}
      aria-valuenow={frame}
      aria-valuetext={formatTimecode(frame, fps)}
      onPointerDown={dragPlayhead}
      onContextMenu={(event) => {
        const { element, header } = timelineRuntime;
        const box = element?.getBoundingClientRect();
        const x = event.clientX - (box?.left ?? 0) + (element?.scrollLeft ?? 0);
        const at = (x - header) / useSequenceView.getState().zoom;
        contextMenu("Ruler", rulerMenu(Math.max(0, Math.round(at))))(event);
      }}
    />
  );
}

function MarkerFlag({
  marker,
  zoom,
  isSelected,
}: {
  marker: Marker;
  zoom: number;
  isSelected: boolean;
}) {
  const { id, name, frame, color, category, notes } = marker;
  return (
    <button
      type="button"
      className="marker"
      style={{ left: frame * zoom, "--color": color } as CSSProperties}
      aria-label={`Marker ${name}, ${categoryNames[category]}`}
      aria-pressed={isSelected}
      data-tooltip={notes ? `${name}: ${notes}` : name}
      onPointerDown={(event) => dragMarker(event, id)}
      onContextMenu={contextMenu(name, markerMenu(marker))}
    >
      <span>{name}</span>
    </button>
  );
}

export default function Ruler({ from, to }: { from: number; to: number }) {
  const { fps, markers, range } = useScene((state) => state.sequence);
  const length = useScene(filmFrames);
  const zoom = useSequenceView((state) => state.zoom);
  const markerId = useSequenceView((state) => state.markerId);
  const step = rulerStep(zoom, fps);
  const first = Math.max(0, Math.floor(from / step));
  const count = Math.ceil(to / step) - first + 1;

  return (
    <>
      <div className="ruler" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => {
          const frame = (first + index) * step;
          return (
            <span key={frame} style={{ left: frame * zoom, width: step * zoom }}>
              {labelOf(frame, fps)}
            </span>
          );
        })}
        <div className="film-length" style={{ width: length * zoom }} />
      </div>
      <Scrubber />
      {range && (
        <div
          className="play-range"
          style={{
            left: range.start * zoom,
            width: (range.end - range.start) * zoom,
          }}
          role="group"
          aria-label="Playback range"
        >
          <span data-edge="start" onPointerDown={(event) => dragRange(event, "start")} />
          <span data-edge="end" onPointerDown={(event) => dragRange(event, "end")} />
        </div>
      )}
      <div className="markers">
        {markers
          .filter(({ frame }) => frame >= from - 200 / zoom && frame <= to)
          .map((marker) => (
            <MarkerFlag
              key={marker.id}
              marker={marker}
              zoom={zoom}
              isSelected={markerId === marker.id}
            />
          ))}
      </div>
    </>
  );
}
