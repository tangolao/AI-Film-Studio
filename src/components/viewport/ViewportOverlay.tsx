import { Minimize } from "lucide-react";
import { useStudio } from "../../store/useStudioStore";
import { useUi } from "../../store/useUiStore";
import { shotAt, shots } from "../../types/studio";
import CommandButton from "../controls/CommandButton";
import PlayButton from "../timeline/PlayButton";
import Timecode from "../timeline/Timecode";

/** Controls on top of the 3D view. They keep the same dark look in all themes. */
export default function ViewportOverlay() {
  const shot = useStudio((state) => shotAt(state.time));
  const fullscreen = useUi((state) => state.fullscreen);

  return (
    <>
      <p className="camera-label">
        Camera {shot + 1} <span>{shots[shot].name}</span>
      </p>
      <div className="viewport-corner overlay-controls">
        <CommandButton
          id="view.fullscreen"
          label={fullscreen ? "Exit fullscreen" : undefined}
          Icon={fullscreen ? Minimize : undefined}
        />
      </div>
      {fullscreen && (
        <div className="viewport-bar overlay-controls">
          <CommandButton id="playback.previousShot" />
          <PlayButton />
          <CommandButton id="playback.nextShot" />
          <Timecode />
          <CommandButton id="tool.translate" />
          <CommandButton id="tool.rotate" />
          <CommandButton id="tool.scale" />
          <CommandButton id="camera.reset" />
        </div>
      )}
    </>
  );
}
