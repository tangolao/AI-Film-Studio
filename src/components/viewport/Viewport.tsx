import { useEffect } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { useViewportDrop } from "../../hooks/useViewportDrop";
import { useViewportPointer } from "../../hooks/useViewportPointer";
import { usePlayback } from "../../store/usePlaybackStore";
import { useUi } from "../../store/useUiStore";
import CameraRig from "./CameraRig";
import Environment from "./environment/Environment";
import EditorHelpers from "./helpers/EditorHelpers";
import SceneObjects from "./objects/SceneObjects";
import ViewportOverlay from "./ViewportOverlay";

/** Moves the playback time. It works without any object in the scene. */
function PlaybackClock() {
  useFrame((_, delta) => usePlayback.getState().tick(delta));
  return null;
}

export default function Viewport() {
  const fullscreen = useUi((state) => state.fullscreen);
  const pointerEvents = useViewportPointer();
  const { isDropping, dropEvents } = useViewportDrop();

  useEffect(() => {
    // The browser can also leave fullscreen, for example with the Escape key.
    const update = () => {
      if (!document.fullscreenElement) useUi.getState().setFullscreen(false);
    };
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  return (
    <section
      id="viewport"
      className={`studio-viewport ${fullscreen ? "is-fullscreen" : ""}`}
      aria-label="3D viewport"
      data-dropping={isDropping || undefined}
      {...pointerEvents}
      {...dropEvents}
    >
      <Canvas gl={{ preserveDrawingBuffer: true }} dpr={[1, 1.5]}>
        <PlaybackClock />
        <CameraRig />
        <Environment />
        <SceneObjects />
        <EditorHelpers />
      </Canvas>
      <ViewportOverlay />
    </section>
  );
}
