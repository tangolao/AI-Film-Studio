import { ChevronDown, Grid2x2, Minimize } from "lucide-react";
import { getCommand } from "../../commands/commands";
import { cameraMenu, guideMenu } from "../../commands/menus";
import { useEditor } from "../../store/useEditorStore";
import { useShotIndex } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { useShots } from "../../store/useTimelineStore";
import { useUi } from "../../store/useUiStore";
import { openMenuBelow } from "../../utils/contextMenu";
import CommandButton from "../controls/CommandButton";
import PlayButton from "../timeline/PlayButton";
import Timecode from "../timeline/Timecode";

const MENU_LABEL = "Camera and view";
const GUIDE_LABEL = "Composition guides";

/** What the 3D view shows, as a title and a detail. */
function useViewName(): [string, string] {
  const index = useShotIndex();
  const shot = useShots()[index];
  const view = useEditor((state) => state.view);
  const viewedId = useEditor((state) => state.viewCameraId);
  const viewed = useScene((state) =>
    viewedId ? state.objects[viewedId]?.name : undefined,
  );
  const shotCamera = useScene((state) =>
    shot.cameraId ? state.objects[shot.cameraId]?.name : undefined,
  );
  if (view === "camera") {
    return viewed ? ["Camera", viewed] : ["Film", shotCamera ?? shot.name];
  }
  if (view !== "perspective") {
    return [getCommand(`camera.${view}`).label, "Orthographic"];
  }
  // A fixed shot moves the editor view, so it is the camera of that shot.
  return shot.cameraId
    ? ["Editor view", "Perspective"]
    : [`Camera ${index + 1}`, shot.name];
}

function CameraMenuButton() {
  const [title, detail] = useViewName();
  const isOpen = useUi((state) => state.menu?.label === MENU_LABEL);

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
      {title}
      <span>{detail}</span>
      <ChevronDown size={14} aria-hidden="true" />
    </button>
  );
}

function GuideMenuButton() {
  const isOpen = useUi((state) => state.menu?.label === GUIDE_LABEL);
  const isOn = useEditor((state) => state.showGuides);
  return (
    <button
      type="button"
      className="button icon-button"
      aria-label={GUIDE_LABEL}
      aria-haspopup="menu"
      aria-expanded={isOpen}
      aria-pressed={isOn}
      data-tooltip={GUIDE_LABEL}
      data-keys="O"
      onClick={(event) =>
        openMenuBelow(event.currentTarget, GUIDE_LABEL, guideMenu)
      }
    >
      <Grid2x2 size={16} aria-hidden="true" />
    </button>
  );
}

/** Controls on top of the 3D view. They keep the same dark look in all themes. */
export default function ViewportOverlay() {
  const fullscreen = useUi((state) => state.fullscreen);
  const isCameraView = useEditor((state) => state.view === "camera");

  return (
    <>
      <div className="viewport-camera overlay-controls">
        <CameraMenuButton />
      </div>
      <div className="viewport-corner overlay-controls">
        {isCameraView && (
          <>
            <CommandButton id="cinema.editor" />
            <CommandButton id="cinema.lock" />
          </>
        )}
        <GuideMenuButton />
        <CommandButton id="cinema.preview" />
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
