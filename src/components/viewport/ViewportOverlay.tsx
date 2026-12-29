import { ChevronDown, Minimize } from "lucide-react";
import { getCommand } from "../../commands/commands";
import { cameraMenu } from "../../commands/menus";
import { useEditor } from "../../store/useEditorStore";
import { useShotIndex } from "../../store/usePlaybackStore";
import { useTimeline } from "../../store/useTimelineStore";
import { useUi } from "../../store/useUiStore";
import { openMenuBelow } from "../../utils/contextMenu";
import CommandButton from "../controls/CommandButton";
import PlayButton from "../timeline/PlayButton";
import Timecode from "../timeline/Timecode";

const MENU_LABEL = "Camera and view";

function CameraMenuButton() {
  const shot = useShotIndex();
  const shots = useTimeline((state) => state.shots);
  const view = useEditor((state) => state.view);
  const isOpen = useUi((state) => state.menu?.label === MENU_LABEL);
  const isShot = view === "perspective";

  return (
    <button
      type="button"
      className="button camera-label"
      aria-haspopup="menu"
      aria-expanded={isOpen}
      data-tooltip={MENU_LABEL}
      onClick={(event) =>
        openMenuBelow(event.currentTarget, MENU_LABEL, cameraMenu)
      }
    >
      {isShot ? `Camera ${shot + 1}` : getCommand(`camera.${view}`).label}
      <span>{isShot ? shots[shot].name : "Orthographic"}</span>
      <ChevronDown size={14} aria-hidden="true" />
    </button>
  );
}

/** Controls on top of the 3D view. They keep the same dark look in all themes. */
export default function ViewportOverlay() {
  const fullscreen = useUi((state) => state.fullscreen);

  return (
    <>
      <div className="viewport-camera overlay-controls">
        <CameraMenuButton />
      </div>
      <div className="viewport-corner overlay-controls">
        <CommandButton id="view.grid" />
        <CommandButton id="camera.focus" />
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
          <CommandButton id="tool.select" />
          <CommandButton id="tool.translate" />
          <CommandButton id="tool.rotate" />
          <CommandButton id="tool.scale" />
          <CommandButton id="camera.reset" />
        </div>
      )}
    </>
  );
}
