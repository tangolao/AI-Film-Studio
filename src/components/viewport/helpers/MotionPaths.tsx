import { useMemo, useRef, useState } from "react";
import { Line, TransformControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Euler,
  Matrix4,
  Quaternion,
  Vector3,
  type Group,
  type Object3D,
} from "three";
import { beginPointerGesture } from "../../../history/pointerGesture";
import { isVisible } from "../../../scene/hierarchy";
import { worldMatrix } from "../../../scene/matrices";
import { viewportRuntime } from "../../../scene/runtime";
import type { ObjectId } from "../../../scene/types";
import { patchClip } from "../../../sequence/actions";
import { pathRotation } from "../../../sequence/evaluate";
import type { MotionClip, MotionPose } from "../../../sequence/types";
import { useEditor } from "../../../store/useEditorStore";
import { usePlayback } from "../../../store/usePlaybackStore";
import { useScene } from "../../../store/useSceneStore";
import { useSequenceView } from "../../../store/useSequenceView";

/** More paths than this would only hide the scene. */
const MAX_PATHS = 40;
/** The size of a mark, as a part of its distance to the camera. */
const MARK_SIZE = 0.011;

const colors = { from: "#4fbf78", to: "#ff7a59", path: "#ffb062", dim: "#a98a63" };

type Item = {
  clip: MotionClip;
  objectId: ObjectId;
  locked: boolean;
  isSelected: boolean;
  /** Cameras and lights look along the other direction. */
  looksBack: boolean;
};

/** Keeps a group in the space of the parent, which can move as well. */
function useParentSpace(objectId: ObjectId) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    const scene = useScene.getState();
    const parentId = scene.objects[objectId]?.parentId;
    const group = ref.current;
    if (!group) return;
    group.matrix.copy(
      parentId
        ? worldMatrix(scene, parentId, usePlayback.getState().time)
        : new Matrix4(),
    );
    group.matrixWorldNeedsUpdate = true;
  });
  return ref;
}

const worldPlace = new Vector3();

/** Marks stay the same size on the screen, at every distance. */
function resize(mark: Object3D | null, camera: Object3D) {
  if (!mark) return;
  mark.getWorldPosition(worldPlace);
  const flat = camera as Object3D & {
    isOrthographicCamera?: boolean;
    top: number;
    bottom: number;
    zoom: number;
  };
  const distance = flat.isOrthographicCamera
    ? (flat.top - flat.bottom) / flat.zoom
    : worldPlace.distanceTo(camera.position);
  mark.scale.setScalar(Math.max(0.001, distance * MARK_SIZE));
}

function Mark({ item, end }: { item: Item; end: "from" | "to" }) {
  const { clip, isSelected, looksBack } = item;
  const { position } = clip[end];
  const ref = useRef<Group>(null);
  const camera = useThree((state) => state.camera);
  useFrame(() => resize(ref.current, camera));

  // The arrow shows where the object looks at this end.
  const direction = useMemo(() => {
    const path =
      clip.facing === "path"
        ? pathRotation(clip.from.position, clip.to.position, looksBack)
        : null;
    const hasTurn = end === "from" ? clip.turnIn > 0 : clip.turnOut > 0;
    const own = end === "to" && clip.facing === "fixed" ? clip.from : clip[end];
    return path && !hasTurn
      ? path
      : new Quaternion().setFromEuler(new Euler(...own.rotation));
  }, [clip, end, looksBack]);

  return (
    <group
      ref={ref}
      position={position}
      userData={{ motionHandle: { clipId: clip.id, end } }}
    >
      <mesh>
        {end === "from" ? (
          <sphereGeometry args={[1, 16, 12]} />
        ) : (
          <boxGeometry args={[1.7, 1.7, 1.7]} />
        )}
        <meshBasicMaterial
          color={colors[end]}
          depthTest={false}
          transparent
          opacity={isSelected ? 1 : 0.6}
          toneMapped={false}
        />
      </mesh>
      <group quaternion={direction}>
        <mesh
          position={[0, 0, looksBack ? -3 : 3]}
          rotation={[looksBack ? -Math.PI / 2 : Math.PI / 2, 0, 0]}
        >
          <coneGeometry args={[0.7, 2, 12]} />
          <meshBasicMaterial
            color={colors[end]}
            depthTest={false}
            transparent
            opacity={isSelected ? 1 : 0.6}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  );
}

function Path({ item }: { item: Item }) {
  const { clip, isSelected, objectId } = item;
  const ref = useParentSpace(objectId);
  const { from, to } = clip;
  return (
    <group ref={ref} matrixAutoUpdate={false}>
      <Line
        points={[from.position, to.position]}
        color={isSelected ? colors.path : colors.dim}
        lineWidth={isSelected ? 3 : 1.5}
        dashed={!isSelected}
        dashSize={0.12}
        gapSize={0.08}
        depthTest={false}
        transparent
        toneMapped={false}
      />
      <Mark item={item} end="from" />
      <Mark item={item} end="to" />
    </group>
  );
}

/** Moves or turns one end of a movement. */
function HandleGizmo({ item, end }: { item: Item; end: "from" | "to" }) {
  const { clip, objectId } = item;
  const space = useParentSpace(objectId);
  const [proxy, setProxy] = useState<Group | null>(null);
  const tool = useEditor((state) => state.tool);
  const snap = useEditor((state) => state.snap);
  const mode = tool === "rotate" ? "rotate" : "translate";
  const { position, rotation } = clip[end];
  const label = `Move ${end === "from" ? "start" : "end"}`;

  function apply() {
    if (!proxy) return;
    const pose: MotionPose = {
      position: proxy.position.toArray(),
      rotation: [proxy.rotation.x, proxy.rotation.y, proxy.rotation.z],
    };
    patchClip(clip.id, { [end]: pose }, label);
  }

  return (
    <>
      <group ref={space} matrixAutoUpdate={false}>
        <group ref={setProxy} position={position} rotation={rotation} />
      </group>
      {proxy && (
        <TransformControls
          object={proxy}
          mode={mode}
          size={0.75}
          translationSnap={snap.enabled ? snap.distance : null}
          rotationSnap={snap.enabled ? (snap.angle * Math.PI) / 180 : null}
          onMouseDown={() => {
            viewportRuntime.gizmoPressed = true;
            beginPointerGesture(`${label} of ${clip.name}`);
          }}
          onObjectChange={apply}
        />
      )}
    </>
  );
}

/**
 * The movements of the timeline as lines in the scene. They belong to the
 * editor helpers, so they are never in previews or images.
 */
export default function MotionPaths() {
  const scene = useScene();
  const showPaths = useSequenceView((state) => state.showPaths);
  const clipIds = useSequenceView((state) => state.clipIds);
  const handle = useSequenceView((state) => state.handle);

  const items = useMemo(
    () =>
      scene.sequence.tracks
        .filter(({ kind, muted }) => kind === "motion" && !muted)
        .flatMap((track): Item[] => {
          const { objectId, locked } = track;
          const object = objectId ? scene.objects[objectId] : undefined;
          if (!objectId || !object || !isVisible(scene, objectId)) return [];
          return track.clips.flatMap((clip) =>
            clip.kind === "motion" && clip.enabled
              ? [
                  {
                    clip,
                    objectId,
                    locked,
                    isSelected: clipIds.includes(clip.id),
                    looksBack: Boolean(object.camera ?? object.light),
                  },
                ]
              : [],
          );
        })
        // The selected ones always show.
        .sort((a, b) => Number(b.isSelected) - Number(a.isSelected))
        .slice(0, MAX_PATHS),
    [scene, clipIds],
  );

  const shown = showPaths ? items : items.filter((item) => item.isSelected);
  const edited = handle && items.find(({ clip }) => clip.id === handle.clipId);

  return (
    <>
      <group
        ref={(group) => {
          viewportRuntime.motionMarks = group;
          return () => {
            viewportRuntime.motionMarks = null;
          };
        }}
      >
        {shown.map((item) => (
          <Path key={item.clip.id} item={item} />
        ))}
      </group>
      {handle && edited && !edited.locked && (
        <HandleGizmo
          key={`${handle.clipId}-${handle.end}`}
          item={edited}
          end={handle.end}
        />
      )}
    </>
  );
}
