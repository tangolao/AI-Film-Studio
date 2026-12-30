import { describeAssets } from "../assets/library";
import { clearHistory } from "../history/history";
import { viewportRuntime } from "../scene/runtime";
import { pickScene } from "../scene/snapshot";
import { select } from "../scene/selection";
import { useEditor } from "../store/useEditorStore";
import { usePlayback } from "../store/usePlaybackStore";
import { useProject } from "../store/useProjectStore";
import { useScene } from "../store/useSceneStore";
import { useTimeline } from "../store/useTimelineStore";
import {
  PROJECT_FORMAT,
  SCHEMA_VERSION,
  type CameraSettings,
  type Project,
} from "./types";

/* Moves a project between the stores and the project file. */

function readCamera(): CameraSettings {
  const { savedCamera, api } = viewportRuntime;
  // The saved camera is still here when the viewport did not use it yet.
  const { position, target } =
    savedCamera ??
    api?.getCamera() ??
    useScene.getState().film.shots[0].viewpoint;
  const { view, viewCameraId } = useEditor.getState();
  return { view, cameraId: viewCameraId, position, target };
}

/** Collects the open project from the stores. */
export function readLiveProject(): Project {
  const { id, name, createdAt, modifiedAt, metadata } = useProject.getState();
  const scene = pickScene(useScene.getState());
  const { playbackSpeed, loop } = useTimeline.getState();
  return {
    format: PROJECT_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    id,
    name,
    createdAt,
    modifiedAt,
    scene,
    assets: describeAssets(scene),
    camera: readCamera(),
    timeline: { playbackSpeed, loop },
    metadata,
  };
}

/** Shows a project in the studio. Undo starts again from here. */
export function showProject(project: Project) {
  const { id, name, createdAt, modifiedAt, assets, metadata } = project;
  const { cameraReset, update } = useEditor.getState();

  usePlayback.setState({ time: 0, playing: false });
  useTimeline.setState(project.timeline);
  useScene.setState(project.scene);
  useProject.setState({ id, name, createdAt, modifiedAt, assets, metadata });
  select([]);
  clearHistory();

  // The camera rig uses this instead of flying to the first shot.
  viewportRuntime.savedCamera = project.camera;
  update({
    closedIds: [],
    view: project.camera.view,
    viewCameraId: project.camera.cameraId,
    cameraReset: cameraReset + 1,
  });
}
