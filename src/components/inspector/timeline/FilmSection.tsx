import {
  setDuration,
  setFrameRate,
  setRange,
} from "../../../sequence/actions";
import { sequenceHints } from "../../../sequence/problems";
import { filmFrames, formatLength, MAX_SECONDS } from "../../../sequence/time";
import { frameRates } from "../../../sequence/types";
import { useScene } from "../../../store/useSceneStore";
import CommandButton from "../../controls/CommandButton";
import { CheckSetting, SelectSetting } from "../../controls/settings";
import TimeField from "./TimeField";

const LENGTHS = [15, 30, 60, 120, 300];

/** Frame rate, length, and playback range of the film. */
export default function FilmSection() {
  const scene = useScene();
  const { fps, duration, range } = scene.sequence;
  const frames = filmFrames(scene);
  const last = MAX_SECONDS * fps;

  return (
    <section className="inspector-section" aria-labelledby="film-title">
      <h3 id="film-title">Film</h3>
      <SelectSetting
        label="Frame rate"
        value={fps}
        options={frameRates.map((value) => ({ value, label: `${value} fps` }))}
        onChange={setFrameRate}
      />
      <p className="hint">
        Clips keep their time in seconds. They move to the nearest new frame.
      </p>
      <CheckSetting
        label="End with the last shot"
        value={duration === null}
        onChange={(value) => void setDuration(value ? null : frames)}
      />
      <TimeField
        label="Length"
        value={frames}
        min={1}
        max={last}
        onChange={(value) => void setDuration(value)}
      />
      <div className="button-row">
        {LENGTHS.map((seconds) => (
          <button
            key={seconds}
            type="button"
            className="button"
            aria-pressed={duration === seconds * fps}
            onClick={() => void setDuration(seconds * fps)}
          >
            {seconds < 60 ? `${seconds} s` : `${seconds / 60} min`}
          </button>
        ))}
      </div>
      {duration !== null && (
        <p className="hint">
          The camera of the last shot stays when the film is longer than its
          shots.
        </p>
      )}
      <h4>Playback range</h4>
      {range ? (
        <>
          <TimeField
            label="From"
            value={range.start}
            max={range.end - 1}
            onChange={(start) => setRange({ ...range, start })}
          />
          <TimeField
            label="To"
            value={range.end}
            min={range.start + 1}
            max={last}
            onChange={(end) => setRange({ ...range, end })}
          />
          <p className="object-type">{formatLength(range.end - range.start, fps)}</p>
        </>
      ) : (
        <p className="hint">
          The whole film plays. Hold Shift and drag on the ruler to play only a
          part.
        </p>
      )}
      <div className="button-row">
        <CommandButton id="playback.rangeStart" />
        <CommandButton id="playback.rangeEnd" />
        <CommandButton id="playback.rangeSelection" />
        <CommandButton id="playback.rangeClear" />
        <CommandButton id="playback.loop" />
      </div>
      {sequenceHints(scene).map((text) => (
        <p key={text} className="warning-text" role="note">
          {text}
        </p>
      ))}
    </section>
  );
}
