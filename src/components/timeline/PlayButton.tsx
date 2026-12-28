import { Pause, Play } from "lucide-react";
import { useStudio } from "../../store/useStudioStore";
import CommandButton from "../controls/CommandButton";

export default function PlayButton() {
  const playing = useStudio((state) => state.playing);

  return (
    <CommandButton
      id="playback.toggle"
      label={playing ? "Pause" : "Play"}
      Icon={playing ? Pause : Play}
      className="play-button"
    />
  );
}
