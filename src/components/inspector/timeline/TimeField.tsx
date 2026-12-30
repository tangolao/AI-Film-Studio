import {
  formatTimecode,
  parseTimecode,
  toSeconds,
} from "../../../sequence/time";
import { useScene } from "../../../store/useSceneStore";
import TextField from "../../controls/TextField";

type Props = {
  label: string;
  /** In frames. */
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onChange: (frame: number) => void;
};

/** One moment or length, as a timecode and as a number of frames. */
export default function TimeField({
  label,
  value,
  min = 0,
  max = Infinity,
  disabled,
  onChange,
}: Props) {
  const fps = useScene((state) => state.sequence.fps);
  const isInside = (frame: number | null): frame is number =>
    frame !== null && frame >= min && frame <= max;
  const readFrame = (text: string) =>
    /^\s*\d+\s*$/.test(text) ? Number(text) : null;

  return (
    <div className="time-row">
      <span>{label}</span>
      <TextField
        label={`${label}, timecode`}
        value={formatTimecode(value, fps)}
        disabled={disabled}
        isValid={(text) => isInside(parseTimecode(text, fps))}
        onCommit={(text) => onChange(parseTimecode(text, fps) ?? value)}
      />
      <TextField
        label={`${label}, frames`}
        value={String(value)}
        disabled={disabled}
        isValid={(text) => isInside(readFrame(text))}
        onCommit={(text) => onChange(readFrame(text) ?? value)}
      />
      <small>{Math.round(toSeconds(value, fps) * 100) / 100} s</small>
    </div>
  );
}
