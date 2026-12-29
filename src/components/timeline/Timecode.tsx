import { usePlayback } from "../../store/usePlaybackStore";
import { useShots } from "../../store/useTimelineStore";
import { durationOf } from "../../timeline/timeline";
import { formatTime } from "../../utils/playback";

export default function Timecode() {
  const time = usePlayback((state) => state.time);
  const duration = durationOf(useShots());

  return (
    <p className="timecode">
      <strong>{formatTime(time)}</strong> / {formatTime(duration)}
    </p>
  );
}
