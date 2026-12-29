import { useMemo, useRef } from "react";
import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { Group, Sprite } from "three";
import { viewedCameraId } from "../../../cinema/actions";
import { shotsOfCamera } from "../../../cinema/changes";
import { cameraPose } from "../../../cinema/evaluate";
import type { CameraData } from "../../../cinema/types";
import { isVisible } from "../../../scene/hierarchy";
import type { ObjectId } from "../../../scene/types";
import { useEditor } from "../../../store/useEditorStore";
import { usePlayback } from "../../../store/usePlaybackStore";
import { useScene } from "../../../store/useSceneStore";
import { shotStart } from "../../../timeline/timeline";
import { markIcon, resizeMark } from "./markIcons";
import { useMarks } from "./useMarks";

type Points = [number, number, number][];

const corners: Points = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
];
const outline: Points = corners.flatMap((corner, index) => [
  corner,
  corners[(index + 1) % 4],
]);
/** Shows which side of the picture is up. */
const top: Points = [
  [-0.35, 1.1, -1],
  [0, 1.5, -1],
  [0, 1.5, -1],
  [0.35, 1.1, -1],
];
const direction: Points = [
  [0, 0, 0],
  [0, 0, -1],
];
/** The part of the scene that a perspective camera sees, one meter deep. */
const pyramid: Points = [
  ...outline,
  ...top,
  ...corners.flatMap((corner): Points => [[0, 0, 0], corner]),
];
/** An orthographic camera sees a box. */
const box: Points = [
  ...outline,
  ...top,
  ...outline.map(([x, y]): Points[number] => [x, y, 0]),
  ...corners.flatMap(([x, y]): Points => [
    [x, y, 0],
    [x, y, -1],
  ]),
];
const cross: Points = [
  [-0.14, 0, 0],
  [0.14, 0, 0],
  [0, -0.14, 0],
  [0, 0.14, 0],
  [0, 0, -0.14],
  [0, 0, 0.14],
];

const lineLook = {
  segments: true,
  transparent: true,
  toneMapped: false,
  fog: false,
} as const;

/** The way that a moving camera takes, as separate line pieces. */
function useMovePath(id: ObjectId, camera: CameraData): Points | null {
  const scene = useScene();
  return useMemo(() => {
    const { type, start, duration } = camera.move;
    if (type === "static" || type === "pan" || type === "tilt") return null;
    const { shots } = scene.film;
    const [index] = shotsOfCamera(scene, id);
    const from = index === undefined ? 0 : shotStart(shots, index);
    const length =
      index === undefined
        ? duration
        : Math.min(duration, Math.max(0, shots[index].duration - start - 0.001));
    const points = Array.from({ length: 33 }, (_, step) => {
      const time = from + start + (length * step) / 32;
      return cameraPose(scene, id, time)?.position.toArray() ?? [0, 0, 0];
    }) as Points;
    return points.slice(1).flatMap((point, step) => [points[step], point]);
  }, [scene, id, camera]);
}

function MovePath({ id, camera }: { id: ObjectId; camera: CameraData }) {
  const path = useMovePath(id, camera);
  if (!path) return null;
  return (
    <Line {...lineLook} points={path} color="#ffb062" lineWidth={2.5} opacity={0.9} />
  );
}

/** Lines that follow a camera. They show the pose with target and movement. */
function CameraShape({
  id,
  camera,
  isSelected,
}: {
  id: ObjectId;
  camera: CameraData;
  isSelected: boolean;
}) {
  const frame = useRef<Group>(null);
  const focusFrame = useRef<Group>(null);
  const aim = useRef<Group>(null);
  const ray = useRef<Group>(null);
  const isFlat = camera.projection === "orthographic";

  useFrame(() => {
    const scene = useScene.getState();
    const pose = cameraPose(scene, id, usePlayback.getState().time);
    if (!pose || !frame.current) return;
    const { position, quaternion, halfHeight, orthoHeight, pivot, focus } = pose;
    const ratio = pose.aspect ?? 1;
    const depth = isSelected ? Math.min(2.5, Math.max(0.6, focus * 0.5)) : 0.5;
    // An orthographic picture has the same size at every distance.
    const sizeAt = (distance: number) =>
      isFlat ? orthoHeight / 2 : halfHeight * distance;

    const place = (group: Group | null, x: number, y: number, z: number) => {
      group?.position.copy(position);
      group?.quaternion.copy(quaternion);
      group?.scale.set(x, y, z);
    };
    place(frame.current, sizeAt(depth) * ratio, sizeAt(depth), depth);
    place(focusFrame.current, sizeAt(focus) * ratio, sizeAt(focus), focus);
    place(ray.current, 1, 1, position.distanceTo(pivot));
    aim.current?.position.copy(pivot);
  });

  const hasTarget = camera.target.type !== "none";
  const showsFocus = camera.depthOfField.enabled || camera.focus.mode === "object";
  return (
    <>
      <group ref={frame}>
        <Line
          {...lineLook}
          key={camera.projection}
          points={isFlat ? box : pyramid}
          color={isSelected ? "#ffb062" : "#dfe6f2"}
          lineWidth={isSelected ? 2 : 1.2}
          opacity={isSelected ? 0.95 : 0.6}
        />
      </group>
      {isSelected && (
        <>
          <group ref={ray}>
            <Line
              {...lineLook}
              points={direction}
              color="#ffb062"
              lineWidth={1}
              opacity={0.55}
            />
          </group>
          {hasTarget && (
            <group ref={aim}>
              <Line {...lineLook} points={cross} color="#ffb062" lineWidth={2.5} />
            </group>
          )}
          {showsFocus && (
            <group ref={focusFrame}>
              <Line
                {...lineLook}
                points={outline}
                color="#74bfff"
                lineWidth={1.5}
                opacity={0.8}
              />
            </group>
          )}
          <MovePath id={id} camera={camera} />
        </>
      )}
    </>
  );
}

function CameraMark({
  id,
  isSelected,
  isMain,
}: {
  id: ObjectId;
  isSelected: boolean;
  isMain: boolean;
}) {
  const ref = useRef<Sprite>(null);

  useFrame(({ camera, size }) => {
    const pose = cameraPose(useScene.getState(), id, usePlayback.getState().time);
    if (!ref.current || !pose) return;
    ref.current.position.copy(pose.position);
    resizeMark(ref.current, camera, size.height);
  });

  return (
    <sprite
      ref={ref}
      material={markIcon("camera", isMain, isSelected)}
      userData={{ objectId: id }}
      renderOrder={8}
      dispose={null}
    />
  );
}

/** Icons and frames for all cameras, and details for the selected ones. */
export default function CameraHelpers() {
  const scene = useScene();
  const selectedIds = useEditor((state) => state.selectedIds);
  // These two decide which camera the view looks through.
  useEditor((state) => state.view);
  useEditor((state) => state.viewCameraId);
  const connect = useMarks();
  const viewed = viewedCameraId();
  const cameras = Object.values(scene.objects).flatMap(({ id, camera }) =>
    // The view is inside of its own camera, so the icon would cover it.
    camera && id !== viewed && isVisible(scene, id) ? [{ id, camera }] : [],
  );

  return (
    <>
      <group ref={connect}>
        {cameras.map(({ id }) => (
          <CameraMark
            key={id}
            id={id}
            isSelected={selectedIds.includes(id)}
            isMain={scene.film.activeCameraId === id}
          />
        ))}
      </group>
      {cameras.map(({ id, camera }) => (
        <CameraShape
          key={id}
          id={id}
          camera={camera}
          isSelected={selectedIds.includes(id)}
        />
      ))}
    </>
  );
}
