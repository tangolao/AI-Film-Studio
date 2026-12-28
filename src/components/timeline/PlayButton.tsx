import { Pause, Play } from "lucide-react";
import { usePlayback } from "../../store/usePlaybackStore";
import CommandButton from "../controls/CommandButton";

export default function PlayButton() {
  const playing = usePlayback((state) => state.playing);

  return (
    <CommandButton
      id="playback.toggle"
      label={playing ? "Pause" : "Play"}
      Icon={playing ? Pause : Play}
      className="play-button"
    />
  );
}
