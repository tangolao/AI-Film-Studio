import { Repeat, TriangleAlert, Undo2 } from "lucide-react";
import { memo, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { menuOfClip } from "../../commands/timelineMenus";
import { nudgeClips, selectClips, setClipEdge, toggleClip } from "../../sequence/actions";
import { blendInOf, clipEnd } from "../../sequence/evaluate";
import { formatLength } from "../../sequence/time";
import type { AnimationClip, Clip, Track } from "../../sequence/types";
import { useAssets } from "../../store/useAssetStore";
import { useSequenceView } from "../../store/useSequenceView";
import { contextMenu } from "../../utils/contextMenu";
import { dragClip, type ClipEdge } from "./drag";
import { useClipProblem } from "./useClipProblem";

/** Below this width there is no space for text or handles. */
const MIN_TEXT = 34;
const MIN_HANDLES = 24;

/** The length of one repeat on the timeline, in frames. */
function useRepeatLength(clip: Clip, fps: number) {
  return useAssets(({ records }) => {
    if (clip.kind !== "animation" || !clip.loop) return 0;
    const asset = records[clip.source.assetId];
    if (asset?.type !== "model") return 0;
    const info = asset.model.clips.find(({ name }) => name === clip.source.clip);
    return info ? (info.duration * fps) / clip.speed : 0;
  });
}

/** The colors that a light clip goes through. */
function backgroundOf(clip: Clip) {
  if (clip.kind !== "light" || clip.property !== "color") return undefined;
  return `linear-gradient(90deg, ${clip.from}, ${clip.to})`;
}

type Props = {
  clip: Clip;
  track: Track;
  zoom: number;
  fps: number;
  isSelected: boolean;
};

function ClipView({ clip, track, zoom, fps, isSelected }: Props) {
  const problem = useClipProblem(track, clip);
  const repeat = useRepeatLength(clip, fps) * zoom;
  const width = Math.max(2, clip.length * zoom);
  const lane = track.clips as AnimationClip[];
  const blend =
    clip.kind === "animation" ? blendInOf(clip, lane) * zoom : 0;
  const blendOut = clip.kind === "animation" ? clip.blendOut * zoom : 0;
  const offset =
    clip.kind === "animation" && repeat > 0
      ? -((clip.offset * fps * zoom) / clip.speed) % repeat
      : 0;
  const gradient = backgroundOf(clip);

  function handleKey(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    // Alt keeps the arrows free for the playhead.
    if (!step || !event.altKey) return;
    event.preventDefault();
    if (!useSequenceView.getState().clipIds.includes(clip.id)) {
      selectClips([clip.id]);
    }
    if (event.shiftKey) setClipEdge(clip.id, "end", clipEnd(clip) + step);
    else nudgeClips(step);
  }

  function handleClick(event: MouseEvent) {
    // A pointer already did this when it went down.
    if (event.detail !== 0) return;
    if (event.shiftKey || event.metaKey || event.ctrlKey) toggleClip(clip.id);
    else selectClips([clip.id]);
  }

  const handle = (edge: ClipEdge) => (
    <span
      className="clip-edge"
      data-edge={edge}
      onPointerDown={(event) => {
        event.stopPropagation();
        dragClip(event, clip.id, edge);
      }}
    />
  );

  return (
    <button
      type="button"
      className="clip"
      data-kind={clip.kind}
      data-off={!clip.enabled || undefined}
      data-problem={problem ? true : undefined}
      data-locked={track.locked || undefined}
      aria-pressed={isSelected}
      aria-label={`${clip.name}, from ${formatLength(clip.start, fps)} for ${formatLength(clip.length, fps)}${problem ? `. ${problem}` : ""}`}
      title={problem ?? undefined}
      style={
        {
          left: clip.start * zoom,
          width,
          "--blend-in": `${blend}px`,
          "--blend-out": `${blendOut}px`,
        } as CSSProperties
      }
      onPointerDown={(event) => dragClip(event, clip.id, null)}
      onClick={handleClick}
      onKeyDown={handleKey}
      onContextMenu={(event) => {
        if (!useSequenceView.getState().clipIds.includes(clip.id)) {
          selectClips([clip.id]);
        }
        contextMenu(clip.name, menuOfClip(clip))(event);
      }}
    >
      {repeat >= 8 && (
        <span
          className="clip-repeats"
          style={{ backgroundSize: `${repeat}px 100%`, backgroundPositionX: offset }}
        />
      )}
      {gradient && <span className="clip-colors" style={{ background: gradient }} />}
      {blend > 2 && <span className="clip-blend" data-edge="start" />}
      {blendOut > 2 && <span className="clip-blend" data-edge="end" />}
      {width >= MIN_TEXT && (
        <span className="clip-text">
          {problem && <TriangleAlert size={12} aria-hidden="true" />}
          <strong>{clip.name}</strong>
          {clip.kind === "animation" && clip.loop && width > 90 && (
            <Repeat size={11} aria-hidden="true" />
          )}
          {clip.kind === "animation" && clip.reverse && (
            <Undo2 size={11} aria-hidden="true" />
          )}
          {width > 120 && <small>{formatLength(clip.length, fps)}</small>}
        </span>
      )}
      {width >= MIN_HANDLES && !track.locked && (
        <>
          {handle("start")}
          {handle("end")}
        </>
      )}
    </button>
  );
}

export default memo(ClipView);
