import { filmFrames, formatTimecode, frameAt } from "../../sequence/time";
import { usePlayback } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";

/** Shows the playhead over the picture, where nothing can be typed. */
export default function Timecode() {
  const fps = useScene((state) => state.sequence.fps);
  const length = useScene(filmFrames);
  const frame = usePlayback((state) => frameAt(state.time, fps));

  return (
    <p className="timecode">
      <strong>{formatTimecode(frame, fps)}</strong> /{" "}
      {formatTimecode(length, fps)}
    </p>
  );
}
