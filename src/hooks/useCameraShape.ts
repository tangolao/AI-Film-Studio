import { ratioOf } from "../cinema/lens";
import { useEditor } from "../store/useEditorStore";
import { useShotIndex } from "../store/usePlaybackStore";
import { useScene } from "../store/useSceneStore";

/**
 * The shape of the picture in the camera view, or null when the 3D view fills
 * its space. It only changes at a cut, not on every frame.
 */
export function useCameraShape(): number | null {
  const isCameraView = useEditor((state) => state.view === "camera");
  const viewedId = useEditor((state) => state.viewCameraId);
  const shotIndex = useShotIndex();
  return useScene(({ objects, film }) => {
    if (!isCameraView) return null;
    const id =
      viewedId && objects[viewedId]?.camera
        ? viewedId
        : film.shots[shotIndex].cameraId;
    const camera = id ? objects[id]?.camera : null;
    return camera ? ratioOf(camera.aspect) : null;
  });
}
