import { memo, useMemo, type CSSProperties } from "react";
import {
  buildRows,
  visibleClips,
  visibleRows,
  type TrackRow,
} from "../../sequence/rows";
import { activeTracks } from "../../sequence/evaluate";
import { timelineFrames } from "../../sequence/view";
import { useScene } from "../../store/useSceneStore";
import { useSequenceView } from "../../store/useSequenceView";
import ClipView from "./ClipView";
import { dragBox } from "./drag";
import RowHeader from "./RowHeader";
import Ruler from "./Ruler";
import ShotRow from "./ShotRow";
import { useTimelineDrop } from "./useTimelineDrop";
import {
  HEAD_HEIGHT,
  useFilmLength,
  usePlayhead,
  useTimelineView,
} from "./useTimelineView";
import { useWheelZoom } from "./useWheelZoom";

const TrackClips = memo(function TrackClips({
  row,
  zoom,
  fps,
  from,
  to,
}: {
  row: TrackRow;
  zoom: number;
  fps: number;
  from: number;
  to: number;
}) {
  const selected = useSequenceView((state) => state.clipIds);
  return visibleClips(row.track.clips, from, to).map((clip) => (
    <ClipView
      key={clip.id}
      clip={clip}
      track={row.track}
      zoom={zoom}
      fps={fps}
      isSelected={selected.includes(clip.id)}
    />
  ));
});

/** Lines and boxes that only show during a drag. */
function Feedback({ zoom, header }: { zoom: number; header: number }) {
  const drag = useSequenceView((state) => state.drag);
  if (!drag) return null;
  const { snapFrame, box, dropY, text, isInvalid } = drag;
  return (
    <>
      {snapFrame !== null && (
        <div className="snap-line" style={{ left: header + snapFrame * zoom }} />
      )}
      {box && (
        <div
          className="selection-box"
          style={{
            left: header + box.x,
            top: box.y,
            width: box.width,
            height: box.height,
          }}
        />
      )}
      {dropY !== null && <div className="drop-line" style={{ top: dropY }} />}
      {text && (
        <p className="drag-text" data-invalid={isInvalid || undefined} role="status">
          {text}
        </p>
      )}
    </>
  );
}

/** The tracks with their clips. Only the part on the screen is rendered. */
export default function SequenceEditor() {
  const sequence = useScene((state) => state.sequence);
  const zoom = useSequenceView((state) => state.zoom);
  const rowSize = useSequenceView((state) => state.rowSize);
  const closedIds = useSequenceView((state) => state.closedIds);
  const targetId = useSequenceView((state) => state.drag?.targetId);
  const frames = useScene(timelineFrames);
  const length = useFilmLength();
  const { ref, view, header } = useTimelineView();
  const { line, grip } = usePlayhead();
  useWheelZoom(ref);

  const { rows, height } = useMemo(
    () => buildRows(sequence, closedIds, rowSize),
    [sequence, closedIds, rowSize],
  );
  const activeIds = useMemo(
    () => new Set(activeTracks(sequence).map(({ id }) => id)),
    [sequence],
  );
  const drop = useTimelineDrop(rows);

  const width = header + frames * zoom;
  const from = Math.max(0, view.left / zoom);
  const to = Math.max(1, view.right / zoom);

  return (
    <div
      ref={ref}
      className="sequence"
      style={{ "--header": `${header}px`, "--head": `${HEAD_HEIGHT}px` } as CSSProperties}
      data-narrow={header < 200 || undefined}
      {...drop}
    >
      <div className="sequence-content" style={{ width }}>
        <div className="sequence-head">
          <div className="sequence-corner">
            {sequence.tracks.length === 0
              ? "No tracks yet"
              : `${sequence.tracks.length} ${sequence.tracks.length === 1 ? "track" : "tracks"}`}
          </div>
          <div className="sequence-ruler">
            <Ruler from={from} to={to} />
            <div ref={grip} className="playhead-grip" />
          </div>
        </div>
        <div
          className="sequence-rows"
          style={{ height: height + 40 }}
          onPointerDown={dragBox}
        >
          {visibleRows(rows, view.top - HEAD_HEIGHT, view.bottom).map((row) => (
            <div
              key={row.id}
              className="sequence-row"
              data-type={row.type}
              data-target={targetId === row.id || undefined}
              data-inactive={
                (row.type === "track" && !activeIds.has(row.id)) || undefined
              }
              data-closed={(row.type === "track" && row.isClosed) || undefined}
              style={{ top: row.top, height: row.height }}
            >
              <RowHeader row={row} />
              <div className="lane">
                {row.type === "shots" && <ShotRow zoom={zoom} />}
                {row.type === "track" && (
                  <TrackClips row={row} zoom={zoom} fps={sequence.fps} from={from} to={to} />
                )}
              </div>
            </div>
          ))}
          <div className="film-end" style={{ left: header + length * zoom }} />
          <div className="playhead-space">
            <div ref={line} className="playhead" />
          </div>
          <Feedback zoom={zoom} header={header} />
        </div>
      </div>
    </div>
  );
}
