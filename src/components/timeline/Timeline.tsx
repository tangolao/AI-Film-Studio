import type { CSSProperties } from "react";
import { shotMenu, timelineMenu } from "../../commands/menus";
import { useLayout } from "../../store/useLayoutStore";
import { usePlayback, useShotIndex } from "../../store/usePlaybackStore";
import { useTimeline } from "../../store/useTimelineStore";
import { useUi } from "../../store/useUiStore";
import { durationOf, shotIndexAt } from "../../timeline/timeline";
import { contextMenu } from "../../utils/contextMenu";
import { goToShot } from "../../utils/playback";
import CommandButton from "../controls/CommandButton";
import PlayButton from "./PlayButton";
import Timecode from "./Timecode";

/** Finds a distance between numbers that leaves enough space for them. */
function markStep(duration: number) {
  const steps = [1, 5, 10, 30, 60, 300, 600];
  return steps.find((step) => duration / step <= 40) ?? 1800;
}

function percent(time: number, duration: number) {
  return `${(time / duration) * 100}%`;
}

function Ruler() {
  const shots = useTimeline((state) => state.shots);
  const duration = durationOf(shots);
  const step = markStep(duration);
  const count = Math.floor(duration / step) + 1;

  return (
    <div className="ruler" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => {
        const second = index * step;
        return (
          <span
            key={second}
            className={index % 5 === 0 ? "major" : undefined}
            data-end={second === duration || undefined}
            style={{ left: percent(second, duration) }}
          >
            {second}
          </span>
        );
      })}
    </div>
  );
}

/** The time slider and the playhead line. Only this part renders on playback. */
function Scrubber() {
  const time = usePlayback((state) => state.time);
  const update = usePlayback((state) => state.update);
  const shots = useTimeline((state) => state.shots);
  const duration = durationOf(shots);

  return (
    <>
      <input
        className="scrubber"
        aria-label="Timeline"
        aria-valuetext={`${time.toFixed(1)} seconds, ${shots[shotIndexAt(shots, time)].name}`}
        type="range"
        min="0"
        max={duration}
        step=".01"
        value={time}
        onChange={(event) =>
          update({ time: event.target.valueAsNumber, playing: false })
        }
      />
      <div className="playhead" style={{ left: percent(time, duration) }} />
    </>
  );
}

export default function Timeline() {
  const collapsed = useLayout((state) => state.collapsed.timeline);
  const fullscreen = useUi((state) => state.fullscreen);
  const selected = useShotIndex();
  const shots = useTimeline((state) => state.shots);

  return (
    <footer
      id="panel-timeline"
      className="panel studio-timeline"
      aria-labelledby="timeline-title"
      role="region"
      inert={collapsed || fullscreen}
      onContextMenu={contextMenu("Timeline", timelineMenu)}
    >
      <div className="transport">
        <h2 id="timeline-title">Timeline</h2>
        <div className="button-group" role="group" aria-label="Playback">
          <CommandButton id="playback.start" />
          <CommandButton id="playback.previousShot" />
          <CommandButton id="playback.stepBack" />
          <PlayButton />
          <CommandButton id="playback.stepForward" />
          <CommandButton id="playback.nextShot" />
        </div>
        <Timecode />
      </div>

      <div className="track">
        <Ruler />
        <div className="clips">
          {shots.map((shot, index) => (
            <button
              key={shot.id}
              type="button"
              className="clip"
              style={{ "--length": shot.duration } as CSSProperties}
              aria-label={`Go to ${shot.name}`}
              aria-current={selected === index || undefined}
              onClick={() => goToShot(index)}
              onContextMenu={contextMenu(shot.name, shotMenu(index))}
            >
              {shot.name}
            </button>
          ))}
        </div>
        <Scrubber />
      </div>
    </footer>
  );
}
