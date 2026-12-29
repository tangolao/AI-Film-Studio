import { usePlayback } from "../../store/usePlaybackStore";
import { useTimeline } from "../../store/useTimelineStore";
import { durationOf } from "../../timeline/timeline";
import { formatTime } from "../../utils/playback";

export default function Timecode() {
  const time = usePlayback((state) => state.time);
  const duration = useTimeline((state) => durationOf(state.shots));

  return (
    <p className="timecode">
      <strong>{formatTime(time)}</strong> / {formatTime(duration)}
    </p>
  );
}
