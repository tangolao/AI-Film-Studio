import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { qualityProfiles } from "../../rendering/settings";
import { useCameraShape } from "../../hooks/useCameraShape";
import { useViewportDrop } from "../../hooks/useViewportDrop";
import { useViewportPointer } from "../../hooks/useViewportPointer";
import { applyFrame } from "../../sequence/runtime";
import { usePlayback } from "../../store/usePlaybackStore";
import { useEditor } from "../../store/useEditorStore";
import { usePreferences } from "../../store/usePreferencesStore";
import { useScene } from "../../store/useSceneStore";
import { useUi } from "../../store/useUiStore";
import CameraPreview from "./CameraPreview";
import CameraRig from "./CameraRig";
import CompositionGuides from "./CompositionGuides";
import ExportFrame from "./ExportFrame";
import Environment from "./environment/Environment";
import EditorHelpers from "./helpers/EditorHelpers";
import RenderLoop from "./RenderLoop";
import SceneObjects from "./objects/SceneObjects";
import ViewportOverlay from "./ViewportOverlay";

/**
 * Moves the playback time and then the whole scene. It runs before everything
 * else, so helpers and cameras always see the current frame.
 */
function PlaybackClock() {
  useFrame((_, delta) => {
    usePlayback.getState().tick(delta);
    applyFrame(usePlayback.getState().time);
  }, -10);
  return null;
}

export default function Viewport() {
  const fullscreen = useUi((state) => state.fullscreen);
  const quality = usePreferences((state) => state.previewQuality);
  const isClear = useScene(
    (state) => state.environment.background.mode === "none",
  );
  const shape = useCameraShape();
  const preview = useEditor((state) => state.preview);
  const activeGuides = useEditor((state) => state.guides);
  const showGuides = useEditor((state) => state.showGuides);
  const playing = usePlayback((state) => state.playing);
  const guides = showGuides && !playing ? activeGuides : [];
  const frameStyle =
    shape === null ? undefined : ({ "--shape": shape } as CSSProperties);
  const content = useRef<Group>(null);
  const helpers = useRef<Group>(null);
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
      data-camera={shape !== null || undefined}
      data-clear={isClear || undefined}
      data-dropping={isDropping || undefined}
      {...pointerEvents}
      {...dropEvents}
    >
      {/* In the camera view, the canvas itself has the shape of the picture. */}
      <div className="viewport-frame" style={frameStyle}>
        <Canvas
        gl={{ preserveDrawingBuffer: true }}
        dpr={[1, qualityProfiles[quality].pixelRatio]}
        shadows="percentage"
      >
        <PlaybackClock />
        <CameraRig />
        <group ref={content}>
          <Environment />
          <SceneObjects />
        </group>
        {/* Helpers never show in effects, playback, or exported images. */}
        <group ref={helpers}>
          <EditorHelpers />
        </group>
        <RenderLoop content={content} helpers={helpers} />
      </Canvas>
        {shape !== null && guides.length > 0 && (
          <CompositionGuides guides={guides} />
        )}
      </div>
      {shape === null && showGuides && !playing && (
        <ExportFrame guides={guides} />
      )}
      {preview && !fullscreen && <CameraPreview source={preview} />}
      <ViewportOverlay />
    </section>
  );
}
