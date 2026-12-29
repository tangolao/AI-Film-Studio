import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { Pause, Play, SkipBack } from "lucide-react";
import type { ClipInfo } from "../../assets/types";
import type { PreviewPlayback } from "./PreviewScene";

type Props = {
  clips: ClipInfo[];
  clipName: string | null;
  playback: RefObject<PreviewPlayback>;
  onSelect: (name: string | null) => void;
};

export default function ClipControls({
  clips,
  clipName,
  playback,
  onSelect,
}: Props) {
  const slider = useRef<HTMLInputElement>(null);
  const label = useRef<HTMLOutputElement>(null);
  const [playing, setPlaying] = useState(playback.current.playing);
  const duration = clips.find((clip) => clip.name === clipName)?.duration ?? 0;

  // Follow the clip without rendering React on every frame.
  useEffect(() => {
    let frame = 0;
    function follow() {
      const { time } = playback.current;
      if (slider.current) slider.current.value = String(time);
      if (label.current) label.current.value = `${time.toFixed(1)} s`;
      frame = requestAnimationFrame(follow);
    }
    follow();
    return () => cancelAnimationFrame(frame);
  }, [playback]);

  function setPlayback(next: Partial<PreviewPlayback>) {
    Object.assign(playback.current, next);
    setPlaying(playback.current.playing);
  }

  const PlayIcon = playing ? Pause : Play;
  const playLabel = playing ? "Pause clip" : "Play clip";
  return (
    <div className="clip-controls">
      <select
        aria-label="Animation clip"
        value={clipName ?? ""}
        onChange={(event) => {
          onSelect(event.target.value || null);
          setPlayback({ time: 0, playing: event.target.value !== "" });
        }}
      >
        <option value="">Rest pose</option>
        {clips.map(({ name }, index) => (
          <option key={`${name}-${index}`} value={name}>
            {name || `Clip ${index + 1}`}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="button icon-button"
        aria-label="Reset clip"
        disabled={!clipName}
        onClick={() => setPlayback({ time: 0, playing: false })}
      >
        <SkipBack size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="button icon-button"
        aria-label={playLabel}
        disabled={!clipName}
        onClick={() => setPlayback({ playing: !playing })}
      >
        <PlayIcon size={15} aria-hidden="true" />
      </button>
      <input
        ref={slider}
        type="range"
        aria-label="Clip time"
        min={0}
        max={duration}
        step={0.01}
        defaultValue={0}
        disabled={!clipName}
        onInput={(event) =>
          setPlayback({
            time: event.currentTarget.valueAsNumber,
            playing: false,
          })
        }
      />
      <span className="clip-time">
        <output ref={label}>0.0 s</output> of {duration.toFixed(1)} s
      </span>
    </div>
  );
}
