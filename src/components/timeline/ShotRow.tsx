import { memo } from "react";
import { Video } from "lucide-react";
import { shotTrackMenu } from "../../commands/timelineMenus";
import { goToFrame, selectShot } from "../../sequence/actions";
import { cutFrames } from "../../sequence/snap";
import { formatLength } from "../../sequence/time";
import { useShotIndex } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { useSequenceView } from "../../store/useSequenceView";
import { useShots } from "../../store/useTimelineStore";
import { contextMenu } from "../../utils/contextMenu";
import { dragShot } from "./drag";
import { useShallow } from "zustand/react/shallow";

/** The shots of the film. They always follow each other without a gap. */
function ShotRow({ zoom }: { zoom: number }) {
  const shots = useShots();
  const objects = useScene((state) => state.objects);
  const fps = useScene((state) => state.sequence.fps);
  const cuts = useScene(useShallow(cutFrames));
  const current = useShotIndex();
  const selected = useSequenceView((state) => state.shotId);

  return shots.map((shot, index) => {
    const camera = shot.cameraId ? objects[shot.cameraId]?.name : null;
    const width = (cuts[index + 1] - cuts[index]) * zoom;
    const flight =
      shot.transition.type === "smooth" && index > 0
        ? Math.min(shot.duration, shot.transition.duration) * fps * zoom
        : 0;
    return (
      <button
        key={shot.id}
        type="button"
        className="clip"
        data-kind="shot"
        style={{ left: cuts[index] * zoom, width: Math.max(2, width) }}
        aria-label={`${shot.name}, ${camera ?? "fixed view"}, ${formatLength(cuts[index + 1] - cuts[index], fps)}`}
        aria-current={current === index || undefined}
        aria-pressed={selected === shot.id}
        onPointerDown={(event) => dragShot(event, index, null)}
        onClick={(event) => {
          if (event.detail !== 0) return;
          selectShot(shot.id);
          goToFrame(cuts[index]);
        }}
        onContextMenu={contextMenu(shot.name, shotTrackMenu(index))}
      >
        {flight > 2 && <span className="clip-flight" style={{ width: flight }} />}
        {width > 34 && (
          <span className="clip-text is-double">
            <strong>
              {index + 1}. {shot.name}
            </strong>
            <small>
              <Video size={11} aria-hidden="true" />
              {camera ?? "Fixed view"}
            </small>
          </span>
        )}
        {width >= 24 && (
          <>
            {index > 0 && (
              <span
                className="clip-edge"
                data-edge="start"
                onPointerDown={(event) => {
                  event.stopPropagation();
                  dragShot(event, index, "start");
                }}
              />
            )}
            <span
              className="clip-edge"
              data-edge="end"
              onPointerDown={(event) => {
                event.stopPropagation();
                dragShot(event, index, "end");
              }}
            />
          </>
        )}
      </button>
    );
  });
}

export default memo(ShotRow);
