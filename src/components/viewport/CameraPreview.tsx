import { useCallback, useEffect } from "react";
import { Eye, Maximize, X } from "lucide-react";
import { selectedCameraId } from "../../cinema/actions";
import { cameraPose, filmPose } from "../../cinema/evaluate";
import { livePreview } from "../../cinema/previews";
import {
  previewSources,
  useEditor,
  type PreviewSource,
} from "../../store/useEditorStore";
import { usePlayback } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { runCommand } from "../../commands/commands";
import CompositionGuides from "./CompositionGuides";

const sourceNames: Record<PreviewSource, string> = {
  film: "Film",
  active: "Main camera",
  selected: "Selected camera",
};

/** The camera of the preview, or null for the film. */
function sourceCamera(source: PreviewSource) {
  if (source === "film") return null;
  const { activeCameraId } = useScene.getState().film;
  return source === "selected"
    ? (selectedCameraId() ?? activeCameraId)
    : activeCameraId;
}

function readPose() {
  const source = useEditor.getState().preview ?? "film";
  const scene = useScene.getState();
  const { time } = usePlayback.getState();
  return cameraPose(scene, sourceCamera(source), time) ?? filmPose(scene, time);
}

/** A small live picture of a cinematic camera over the 3D view. */
export default function CameraPreview({ source }: { source: PreviewSource }) {
  const update = useEditor((state) => state.update);
  const guides = useEditor((state) => state.guides);
  const showGuides = useEditor((state) => state.showGuides);
  // Both can change the name in the window.
  useEditor((state) => state.selectedIds);
  const objects = useScene((state) => state.objects);
  useScene((state) => state.film.activeCameraId);
  const id = sourceCamera(source);
  const name = id ? objects[id]?.name : "Film at the playhead";

  const connect = useCallback((canvas: HTMLCanvasElement | null) => {
    livePreview.canvas = canvas;
  }, []);
  useEffect(() => {
    livePreview.pose = readPose;
    return () => {
      livePreview.pose = () => null;
    };
  }, []);

  function open(command: "view.fullscreen" | null) {
    update({ view: "camera", viewCameraId: id });
    if (command) runCommand(command);
  }

  return (
    <section className="camera-preview overlay-controls" aria-label="Camera preview">
      <div className="camera-preview-bar">
        <select
          aria-label="Preview shows"
          value={source}
          onChange={(event) =>
            update({ preview: event.target.value as PreviewSource })
          }
        >
          {previewSources.map((item) => (
            <option key={item} value={item}>
              {sourceNames[item]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="button icon-button"
          aria-label="Look through this camera"
          data-tooltip="Look through this camera"
          onClick={() => open(null)}
        >
          <Eye size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="button icon-button"
          aria-label="Fullscreen preview"
          data-tooltip="Fullscreen preview"
          onClick={() => open("view.fullscreen")}
        >
          <Maximize size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="button icon-button"
          aria-label="Close preview"
          data-tooltip="Close preview"
          onClick={() => update({ preview: null })}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
      <div className="camera-preview-picture">
        <div>
          <canvas ref={connect} role="img" aria-label={`Picture of ${name}`} />
          {showGuides && <CompositionGuides guides={guides} />}
        </div>
      </div>
      <p>{name}</p>
    </section>
  );
}
