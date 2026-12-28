import { useStudio } from "../../store/useStudioStore";
import { duration } from "../../types/studio";
import { formatTime } from "../../utils/playback";

export default function Timecode() {
  const time = useStudio((state) => state.time);

  return (
    <p className="timecode">
      <strong>{formatTime(time)}</strong> / {formatTime(duration)}
    </p>
  );
}
