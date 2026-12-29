import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { ComponentRef, RefObject } from "react";
import { Grid, OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import {
  AnimationMixer,
  Box3,
  Box3Helper,
  Color,
  type Group,
  type PerspectiveCamera,
} from "three";
import { cameraForBox } from "../../assets/framing";
import type { LoadedModel } from "../../assets/modelLoader";
import { canvasToImage } from "../../assets/thumbnail";
import { previewLights, type PreviewLight } from "./previewLights";

/** The clip position. It changes every frame, so it is not React state. */
export type PreviewPlayback = {
  time: number;
  playing: boolean;
};

export type PreviewApi = {
  resetCamera: () => void;
  /** Takes a picture without the grid and the size box. */
  capture: () => Promise<Blob | null>;
};

type Props = {
  model: LoadedModel;
  clipName: string | null;
  playback: RefObject<PreviewPlayback>;
  light: PreviewLight;
  showGrid: boolean;
  showSize: boolean;
  api: RefObject<PreviewApi | null>;
};

/** Everything inside the preview canvas. It never touches the open scene. */
export default function PreviewScene({
  model,
  clipName,
  playback,
  light,
  showGrid,
  showSize,
  api,
}: Props) {
  const get = useThree((state) => state.get);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const helpers = useRef<Group>(null);

  const box = useMemo(() => {
    model.scene.updateMatrixWorld(true);
    return new Box3().setFromObject(model.scene, true);
  }, [model]);
  const sizeBox = useMemo(() => new Box3Helper(box, new Color("#ffb062")), [box]);
  useEffect(() => () => sizeBox.dispose(), [sizeBox]);

  const size = box.max.clone().sub(box.min);
  const width = Math.max(size.x, size.z, 0.01);
  // Grid squares of 1 cm, 10 cm, 1 m, and so on.
  const cell = 10 ** Math.floor(Math.log10(width));

  useLayoutEffect(() => {
    function resetCamera() {
      const camera = get().camera as PerspectiveCamera;
      const view = cameraForBox(box, camera);
      camera.position.copy(view.position);
      camera.near = view.near;
      camera.far = view.far;
      camera.updateProjectionMatrix();
      controls.current?.target.copy(view.target);
      controls.current?.update();
    }

    api.current = {
      resetCamera,
      capture() {
        const { gl, scene, camera } = get();
        if (helpers.current) helpers.current.visible = false;
        gl.render(scene, camera);
        const picture = canvasToImage(gl.domElement);
        if (helpers.current) helpers.current.visible = true;
        return picture;
      },
    };
    resetCamera();
    return () => {
      api.current = null;
    };
  }, [api, box, get]);

  const player = useMemo(() => {
    const clip = model.clips.find((item) => item.name === clipName);
    if (!clip) return null;
    const mixer = new AnimationMixer(model.scene);
    return { clip, mixer, action: mixer.clipAction(clip) };
  }, [model, clipName]);

  useEffect(() => {
    if (!player) return;
    player.action.play();
    return () => {
      player.mixer.stopAllAction();
    };
  }, [player]);

  useFrame((_, delta) => {
    if (!player) return;
    const state = playback.current;
    const duration = player.clip.duration || 1;
    // A tab in the background can cause one very long frame.
    if (state.playing) state.time += Math.min(delta, 0.1);
    state.time %= duration;
    player.action.time = state.time;
    player.mixer.update(0);
  });

  const { sky, sun, place } = previewLights[light];
  return (
    <>
      <hemisphereLight args={["#ffffff", "#8a8d90"]} intensity={sky} />
      <directionalLight position={[place[0], place[1], place[2]]} intensity={sun} />
      <primitive object={model.scene} dispose={null} />
      <group ref={helpers}>
        {showGrid && (
          <Grid
            position={[
              (box.min.x + box.max.x) / 2,
              box.min.y - width * 0.0005,
              (box.min.z + box.max.z) / 2,
            ]}
            args={[1, 1]}
            infiniteGrid
            cellSize={cell / 2}
            sectionSize={cell}
            cellColor="#5f6266"
            sectionColor="#85888d"
            fadeDistance={width * 14}
          />
        )}
        {showSize && <primitive object={sizeBox} dispose={null} />}
      </group>
      <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.1} />
    </>
  );
}
