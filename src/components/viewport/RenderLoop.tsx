import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { advance, useFrame, useThree } from "@react-three/fiber";
import {
  Vector3,
  type Group,
  type OrthographicCamera,
  type PerspectiveCamera,
} from "three";
import { findHdriHash } from "../../assets/hdriFiles";
import { cameraPose, filmPose, type CameraPose } from "../../cinema/evaluate";
import { exportFrame } from "../../cinema/exportFrame";
import { CameraPair, poseBlur, projectBlur } from "../../cinema/runtime";
import { redrawShadows, refreshShadows } from "../../lighting/shadowUpdates";
import { reportHdriError } from "../../lighting/stage";
import { World } from "../../lighting/world";
import { SceneRenderer } from "../../rendering/sceneRenderer";
import { qualityProfiles } from "../../rendering/settings";
import { viewportRuntime } from "../../scene/runtime";
import { sceneAt } from "../../sequence/evaluate";
import { applyFrame } from "../../sequence/runtime";
import { useAssets } from "../../store/useAssetStore";
import { useEditor } from "../../store/useEditorStore";
import { usePlayback } from "../../store/usePlaybackStore";
import { usePreferences } from "../../store/usePreferencesStore";
import { useScene } from "../../store/useSceneStore";
import { poseOfView, viewCameras } from "./poseOfView";
import { createSmallPictures } from "./smallPictures";

type Props = {
  content: RefObject<Group | null>;
  helpers: RefObject<Group | null>;
};

/**
 * Draws every frame. It replaces the normal drawing of React Three Fiber, so
 * effects, shadows, and exported images all use the project settings.
 */
export default function RenderLoop({ content, helpers }: Props) {
  const get = useThree((state) => state.get);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const renderer = useRef<SceneRenderer | null>(null);

  useEffect(() => {
    if (!content.current || !helpers.current) return;
    const world = new World(gl, scene, {
      findHash: findHdriHash,
      onError: reportHdriError,
      onChange: refreshShadows,
    });
    const holder = content.current;
    holder.add(world.group);
    const next = new SceneRenderer({
      gl,
      scene,
      content: holder,
      helpers: helpers.current,
      world,
    });
    renderer.current = next;
    refreshShadows();

    // A shadow map is only drawn again when something could look different.
    const stops = [
      useScene.subscribe(refreshShadows),
      useAssets.subscribe((state, previous) => {
        if (
          state.records === previous.records &&
          state.problems === previous.problems
        ) {
          return;
        }
        // An HDR image can appear after its file was found.
        next.refreshWorld();
        refreshShadows();
      }),
      usePlayback.subscribe((state, previous) => {
        if (state.time !== previous.time) refreshShadows();
      }),
      useEditor.subscribe((state, previous) => {
        if (state.showEnvironment !== previous.showEnvironment) refreshShadows();
        if (state.view !== previous.view) refreshShadows();
      }),
    ];
    return () => {
      stops.forEach((stop) => stop());
      renderer.current = null;
      next.dispose();
      holder.remove(world.group);
      world.dispose();
    };
  }, [gl, scene, content, helpers]);

  useEffect(() => {
    const exportCameras = new CameraPair();
    const smallCameras = new CameraPair();
    const small = createSmallPictures();

    /** The free camera of the editor as a pose, so exports can crop it. */
    function freePose(): CameraPose {
      const { camera, size } = get();
      const pivot = new Vector3(
        ...(viewportRuntime.api?.getTarget() ?? [0, 0, 0]),
      );
      const { fov, near, far } = camera as PerspectiveCamera;
      const { top, bottom, zoom } = camera as OrthographicCamera;
      const isFlat = "isOrthographicCamera" in camera;
      return {
        position: camera.position.clone(),
        quaternion: camera.quaternion.clone(),
        projection: isFlat ? "orthographic" : "perspective",
        halfHeight: isFlat ? 1 : Math.tan((fov * Math.PI) / 360),
        orthoHeight: isFlat ? (top - bottom) / zoom : 1,
        near,
        far,
        aspect: size.width / size.height,
        pivot,
        focus: camera.position.distanceTo(pivot),
        blur: null,
      };
    }

    const isCameraView = () => useEditor.getState().view === "camera";

    const now = () => usePlayback.getState().time;

    function viewOf(
      pose: CameraPose,
      cameras: CameraPair,
      ratio: number,
      time = now(),
    ) {
      const data = sceneAt(useScene.getState(), time);
      return {
        camera: cameras.apply(pose, ratio),
        data,
        isPerspective: pose.projection === "perspective",
        blur: poseBlur(pose, data.render),
      };
    }

    function captureView(pose: CameraPose, width: number, height: number) {
      // The picture must show exactly the frame at the playhead.
      applyFrame(now());
      const view = viewOf(pose, exportCameras, width / height);
      return renderer.current?.capture(view, width, height) ?? null;
    }

    function exportPose(): CameraPose {
      const scene = useScene.getState();
      const { time } = usePlayback.getState();
      const { exportSource } = scene.render;
      if (exportSource === "shot") return filmPose(scene, time);
      const active =
        exportSource === "active"
          ? cameraPose(scene, scene.film.activeCameraId, time)
          : null;
      return active ?? (isCameraView() ? poseOfView() : freePose());
    }

    viewportRuntime.capture = () => {
      const { size, viewport } = get();
      const pose = exportPose();
      const { width, height } = exportFrame(
        useScene.getState().render,
        pose.aspect ?? size.width / size.height,
        Math.round(size.height * viewport.dpr),
      );
      const url = captureView(pose, width, height);
      return url === null ? null : { url, width, height };
    };

    viewportRuntime.renderFrame = (time, width, height) => {
      const { time: before } = usePlayback.getState();
      const draw = () => advance(performance.now(), false, get());
      usePlayback.getState().update({ time, playing: false });
      // This moves all objects to the new time before the picture.
      draw();
      const url = captureView(
        filmPose(useScene.getState(), time),
        width,
        height,
      );
      usePlayback.getState().update({ time: before });
      return url ?? "";
    };

    viewportRuntime.draw = () => {
      const current = renderer.current;
      if (!current) return;
      const profile = qualityProfiles[usePreferences.getState().previewQuality];
      const { size } = get();
      small.draw((canvas, pose, length, time) => {
        const ratio = pose.aspect ?? size.width / size.height;
        const width = Math.round(ratio >= 1 ? length : length * ratio);
        const height = Math.round(ratio >= 1 ? length / ratio : length);
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        const isOther = time !== null && time !== now();
        if (isOther) applyFrame(time);
        const view = viewOf(pose, smallCameras, ratio, time ?? undefined);
        current.renderSmall(view, profile, canvas, isOther);
        if (isOther) {
          applyFrame(now());
          redrawShadows();
        }
      }, profile.heavyEffects);
      if (small.isDone()) current.freeSmall();

      if (isCameraView()) {
        // The same cameras that the view uses for clicks.
        const ratio = size.width / size.height;
        current.render(viewOf(poseOfView(), viewCameras, ratio), profile);
        return;
      }
      const { camera } = get();
      const data = sceneAt(useScene.getState(), now());
      const isPerspective = "isPerspectiveCamera" in camera;
      current.render(
        { camera, data, isPerspective, blur: projectBlur(data.render, freePose().focus) },
        profile,
      );
    };
    return () => {
      viewportRuntime.capture = null;
      viewportRuntime.renderFrame = null;
      viewportRuntime.draw = null;
    };
  }, [get]);

  // A priority above zero turns off the normal drawing.
  useFrame(() => viewportRuntime.draw?.(), 1);
  return null;
}
