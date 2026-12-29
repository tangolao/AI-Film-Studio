import { useEffect, useRef } from "react";
import type { ComponentRef } from "react";
import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Quaternion, Vector3 } from "three";
import { placeCamera } from "../../cinema/actions";
import { lookRotation } from "../../cinema/evaluate";
import { beginPointerGesture } from "../../history/pointerGesture";
import { isLocked } from "../../scene/hierarchy";
import { useEditor } from "../../store/useEditorStore";
import { usePlayback } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { poseOfView, viewCameras } from "./poseOfView";

/**
 * Makes the 3D view look through a cinematic camera. The camera always comes
 * from the scene data. When it is locked to the view, a drag changes the data.
 */
export default function CinemaView() {
  const isOpen = useEditor((state) => state.view === "camera");
  const id = useEditor((state) => state.viewCameraId);
  const lock = useEditor((state) => state.cameraLock);
  const playing = usePlayback((state) => state.playing);
  const canMove = useScene(
    (state) => !!id && !!state.objects[id]?.camera && !isLocked(state, id),
  );

  useFrame(({ camera, set, size }) => {
    if (useEditor.getState().view !== "camera") return;
    const next = viewCameras.apply(poseOfView(), size.width / size.height);
    if (camera !== next) set({ camera: next });
  });

  return (
    isOpen && lock && id && canMove && !playing && <CameraHandle key={id} id={id} />
  );
}

/** Lets the navigation of the view move a cinematic camera. */
function CameraHandle({ id }: { id: string }) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const isDragging = useRef(false);
  const element = useThree((state) => state.gl.domElement);
  const isFlat = useScene(
    (state) => state.objects[id]?.camera?.projection === "orthographic",
  );
  const camera = isFlat ? viewCameras.orthographic : viewCameras.perspective;

  useEffect(() => {
    // One drag is one undo step. The wheel has no press, so it joins by time.
    const start = () => beginPointerGesture("Move camera with the view");
    element.addEventListener("pointerdown", start, true);
    return () => element.removeEventListener("pointerdown", start, true);
  }, [element]);

  useFrame(() => {
    // The controls must know what the camera turns around now.
    if (!isDragging.current) controls.current?.target.copy(poseOfView().pivot);
  }, -2);

  function move() {
    const target = controls.current?.target;
    const data = useScene.getState().objects[id]?.camera;
    if (!isDragging.current || !target || !data) return;
    const position = camera.position.clone();
    const lean = new Quaternion().setFromAxisAngle(
      new Vector3(0, 0, 1),
      data.roll,
    );
    placeCamera(
      id,
      position,
      lookRotation(position, target).multiply(lean),
      {},
      "Move",
      `${id}.view`,
    );
  }

  return (
    <OrbitControls
      ref={controls}
      camera={camera}
      makeDefault
      enableDamping={false}
      // The size of an orthographic picture is a camera setting.
      enableZoom={!isFlat}
      minDistance={0.05}
      onStart={() => {
        isDragging.current = true;
      }}
      onChange={move}
      onEnd={() => {
        isDragging.current = false;
      }}
    />
  );
}
