import { usePlayback } from "../../store/usePlaybackStore";
import { duration } from "../../types/studio";
import { formatTime } from "../../utils/playback";

export default function Timecode() {
  const time = usePlayback((state) => state.time);

  return (
    <p className="timecode">
      <strong>{formatTime(time)}</strong> / {formatTime(duration)}
    </p>
  );
}
