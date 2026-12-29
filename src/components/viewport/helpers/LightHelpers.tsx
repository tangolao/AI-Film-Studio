import { useMemo, useRef } from "react";
import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import {
  Quaternion,
  Vector3,
  type Group,
  type Sprite,
} from "three";
import type { LightSettings } from "../../../lighting/types";
import { hasDirection } from "../../../lighting/values";
import { isVisible } from "../../../scene/hierarchy";
import { getNode } from "../../../scene/runtime";
import type { ObjectId, SceneObject } from "../../../scene/types";
import { useEditor } from "../../../store/useEditorStore";
import { useScene } from "../../../store/useSceneStore";
import { markIcon, resizeMark } from "./markIcons";
import { useMarks } from "./useMarks";

type Points = [number, number, number][];

/** Turns a path into separate line pieces. */
function path(points: Points): Points {
  return points.slice(1).flatMap((point, index) => [points[index], point]);
}

function circle(radius: number, place: (x: number, y: number) => Points[number]) {
  return path(
    Array.from({ length: 49 }, (_, index) => {
      const angle = (index / 48) * Math.PI * 2;
      return place(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }),
  );
}

function box(size: number, near: number, far: number): Points {
  const corners: [number, number][] = [
    [-size, -size],
    [size, -size],
    [size, size],
    [-size, size],
  ];
  return corners.flatMap(([x, y], index): Points => {
    const [nextX, nextY] = corners[(index + 1) % 4];
    return [
      [x, y, -near],
      [nextX, nextY, -near],
      [x, y, -far],
      [nextX, nextY, -far],
      [x, y, -near],
      [x, y, -far],
    ];
  });
}

/** Lines that show what a light reaches, along its negative Z axis. */
function shapeOf(light: LightSettings): Points {
  const { type, distance, aimDistance, angle, width, height } = light;
  const target: Points = [
    [0, 0, 0],
    [0, 0, -aimDistance],
    [-0.12, 0, -aimDistance],
    [0.12, 0, -aimDistance],
    [0, -0.12, -aimDistance],
    [0, 0.12, -aimDistance],
  ];

  if (type === "directional") {
    return [
      ...target,
      ...circle(0.35, (x, y) => [x, y, 0]),
      ...[-0.35, 0.35].flatMap((x): Points => [
        [x, 0, 0],
        [x, 0, -0.9],
        [0, x, 0],
        [0, x, -0.9],
      ]),
    ];
  }
  if (type === "point") {
    const radius = distance || 0.35;
    return [
      ...circle(radius, (x, y) => [x, y, 0]),
      ...circle(radius, (x, y) => [x, 0, y]),
      ...circle(radius, (x, y) => [0, x, y]),
    ];
  }
  if (type === "spot") {
    const length = distance || aimDistance;
    // A very wide cone would be endless.
    const radius = Math.min(length * 4, length * Math.tan(angle));
    return [
      ...target,
      ...circle(radius, (x, y) => [x, y, -length]),
      ...[
        [radius, 0],
        [-radius, 0],
        [0, radius],
        [0, -radius],
      ].flatMap(([x, y]): Points => [
        [0, 0, 0],
        [x, y, -length],
      ]),
    ];
  }
  if (type === "area") {
    const [x, y] = [width / 2, height / 2];
    return [
      ...target,
      ...path([
        [-x, -y, 0],
        [x, -y, 0],
        [x, y, 0],
        [-x, y, 0],
        [-x, -y, 0],
      ]),
    ];
  }
  return [];
}

const scale = new Vector3();
const rotation = new Quaternion();

/** Shows the reach, the direction, and the target of a selected light. */
function LightShape({ id, light }: { id: ObjectId; light: LightSettings }) {
  const ref = useRef<Group>(null);
  const points = useMemo(() => shapeOf(light), [light]);
  const { enabled, size, near, far } = light.shadow;
  const shadowBox = useMemo(
    () =>
      light.type === "directional" && enabled ? box(size, near, far) : null,
    [light.type, enabled, size, near, far],
  );

  useFrame(() => {
    // The size of the object does not change its light.
    getNode(id)?.matrixWorld.decompose(
      ref.current?.position ?? scale,
      rotation,
      scale,
    );
    ref.current?.quaternion.copy(rotation);
  });

  if (points.length === 0) return null;
  return (
    <group ref={ref}>
      <Line
        // The line keeps its length, so another shape needs a new line.
        key={points.length}
        points={points}
        segments
        color="#ffcf7a"
        lineWidth={1.6}
        transparent
        opacity={0.95}
        toneMapped={false}
        fog={false}
      />
      {shadowBox && (
        <Line
          points={shadowBox}
          segments
          color="#8fb8ff"
          lineWidth={1}
          transparent
          opacity={0.7}
          toneMapped={false}
          fog={false}
        />
      )}
    </group>
  );
}

function LightMark({
  id,
  light,
  isSelected,
}: {
  id: ObjectId;
  light: LightSettings;
  isSelected: boolean;
}) {
  const ref = useRef<Sprite>(null);

  useFrame(({ camera, size }) => {
    const sprite = ref.current;
    const node = getNode(id);
    if (!sprite || !node) return;
    sprite.position.setFromMatrixPosition(node.matrixWorld);
    resizeMark(sprite, camera, size.height);
  });

  return (
    <sprite
      ref={ref}
      material={markIcon(light.type, light.enabled, isSelected)}
      userData={{ objectId: id }}
      renderOrder={8}
      dispose={null}
    />
  );
}

function isMarked(object: SceneObject | undefined): object is SceneObject & {
  light: LightSettings;
} {
  return Boolean(object?.light);
}

/** Icons for all lights, and details for the selected ones. */
export default function LightHelpers() {
  const scene = useScene();
  const { objects } = scene;
  const selectedIds = useEditor((state) => state.selectedIds);
  const connect = useMarks();
  const lights = Object.values(objects)
    .filter(isMarked)
    .filter(({ id }) => isVisible(scene, id));

  return (
    <>
      {/* A click on an icon selects the light. */}
      <group ref={connect}>
        {lights.map(({ id, light }) => (
          <LightMark
            key={id}
            id={id}
            light={light}
            isSelected={selectedIds.includes(id)}
          />
        ))}
      </group>
      {lights.map(
        ({ id, light }) =>
          selectedIds.includes(id) &&
          (hasDirection(light.type) || light.type === "point") && (
            <LightShape key={id} id={id} light={light} />
          ),
      )}
    </>
  );
}
