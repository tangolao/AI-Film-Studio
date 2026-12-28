import type { CSSProperties } from "react";
import { shotMenu, timelineMenu } from "../../commands/menus";
import { useLayout } from "../../store/useLayoutStore";
import { usePlayback } from "../../store/usePlaybackStore";
import { useUi } from "../../store/useUiStore";
import { duration, seconds, shotAt, shots } from "../../types/studio";
import { contextMenu } from "../../utils/contextMenu";
import { goToShot } from "../../utils/playback";
import CommandButton from "../controls/CommandButton";
import PlayButton from "./PlayButton";
import Timecode from "./Timecode";

const marks = Array.from({ length: duration + 1 }, (_, second) => second);

function percent(time: number) {
  return `${(time / duration) * 100}%`;
}

/** The time slider and the playhead line. Only this part renders on playback. */
function Scrubber() {
  const time = usePlayback((state) => state.time);
  const update = usePlayback((state) => state.update);

  return (
    <>
      <input
        className="scrubber"
        aria-label="Timeline"
        aria-valuetext={`${time.toFixed(1)} seconds, ${shots[shotAt(time)].name}`}
        type="range"
        min="0"
        max={duration}
        step=".01"
        value={time}
        onChange={(event) =>
          update({ time: event.target.valueAsNumber, playing: false })
        }
      />
      <div className="playhead" style={{ left: percent(time) }} />
    </>
  );
}

export default function Timeline() {
  const collapsed = useLayout((state) => state.collapsed.timeline);
  const fullscreen = useUi((state) => state.fullscreen);
  const selected = usePlayback((state) => shotAt(state.time));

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
        <div className="ruler" aria-hidden="true">
          {marks.map((second) => (
            <span
              key={second}
              className={second % seconds === 0 ? "major" : undefined}
              style={{ left: percent(second) }}
            >
              {second}
            </span>
          ))}
        </div>
        <div className="clips">
          {shots.map((shot, index) => (
            <button
              key={shot.name}
              type="button"
              className="clip"
              style={{ "--length": seconds } as CSSProperties}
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
