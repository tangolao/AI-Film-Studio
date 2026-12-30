import { useRef } from "react";
import { TransformControls } from "@react-three/drei";
import {
  Matrix4,
  Quaternion,
  Vector3,
  type Camera,
  type Object3D,
  type OrthographicCamera,
} from "three";
import { viewedCameraId } from "../../../cinema/actions";
import { beginPointerGesture } from "../../../history/pointerGesture";
import { describeTransform, setTransforms } from "../../../scene/actions";
import { isLocked, isVisible, topLevelOf } from "../../../scene/hierarchy";
import { matrixToTransform, MIN_SCALE } from "../../../scene/matrices";
import { getNode, useNode, viewportRuntime } from "../../../scene/runtime";
import type { ObjectId, Transform } from "../../../scene/types";
import {
  activeIdOf,
  toolTransforms,
  useEditor,
} from "../../../store/useEditorStore";
import { useIsMoved } from "../../../sequence/useIsMoved";
import { isMovedByTimeline } from "../../../sequence/actions";
import { usePlayback } from "../../../store/usePlaybackStore";
import { useScene } from "../../../store/useSceneStore";
import { useSequenceView } from "../../../store/useSequenceView";

type Drag = {
  position: Vector3;
  inverse: Matrix4;
  /** Other selected objects that follow the active object. */
  others: { id: ObjectId; node: Object3D; world: Matrix4 }[];
};

function readTransform(node: Object3D): Transform {
  const { position, rotation, scale } = node;
  return {
    position: position.toArray(),
    rotation: [rotation.x, rotation.y, rotation.z],
    scale: scale.toArray(),
  };
}

/**
 * The controls expect a perspective camera. In an orthographic view some arrows
 * turn the wrong way and rotation is very slow, because the camera is far away.
 * This gives the controls the real view direction and a useful distance.
 */
function fixOrthographicView(controls: unknown) {
  const gizmo = controls as {
    camera: Camera;
    eye: Vector3;
    worldPosition: Vector3;
  } | null;
  if (!gizmo) return;
  const { eye, worldPosition } = gizmo;
  const camera = gizmo.camera as OrthographicCamera;
  if (!camera.isOrthographicCamera) return;

  // The controls use this distance only for the rotation speed. This is how far
  // a perspective camera would be to show the same area.
  worldPosition.distanceTo = () =>
    ((camera.top - camera.bottom) / camera.zoom) * 1.24;

  const clean = (value: number) => (Math.abs(value) < 1e-4 ? 0 : value);
  // The controls call normalize once per frame, right after they set the eye.
  eye.normalize = () => {
    // The third matrix column points from the scene to the camera. Reading it
    // here must not call normalize again.
    const { elements } = camera.matrixWorld;
    return eye.set(
      clean(elements[8]),
      clean(elements[9]),
      clean(elements[10]),
    );
  };
}

/** The matrix of the space that the position values of an object use. */
function parentMatrix(node: Object3D, hasMotion: boolean) {
  // Leave out the motion offset, or the grid would move with the animation.
  const parent = hasMotion ? node.parent?.parent : node.parent;
  return parent?.matrixWorld ?? new Matrix4();
}

/** Rounds the dragged distance, or the position on the world grid. */
function snapPosition(node: Object3D, start: Vector3, hasMotion: boolean) {
  const { snap, space } = useEditor.getState();
  const round = (value: number) =>
    Math.round(value / snap.distance) * snap.distance;

  const matrix = parentMatrix(node, hasMotion);
  const inverse = matrix.clone().invert();

  if (snap.target === "grid") {
    const from = start.clone().applyMatrix4(matrix);
    const to = node.position.clone().applyMatrix4(matrix);
    // Leave the axes that did not move where they are.
    for (const axis of ["x", "y", "z"] as const) {
      if (Math.abs(to[axis] - from[axis]) > 1e-5) to[axis] = round(to[axis]);
    }
    node.position.copy(to.applyMatrix4(inverse));
    return;
  }

  const turn = new Quaternion();
  if (space === "local") node.getWorldQuaternion(turn);
  const origin = new Vector3().applyMatrix4(matrix);
  const distance = node.position
    .clone()
    .sub(start)
    .applyMatrix4(matrix)
    .sub(origin)
    .applyQuaternion(turn.clone().invert());

  distance.set(round(distance.x), round(distance.y), round(distance.z));
  distance.applyQuaternion(turn).add(origin).applyMatrix4(inverse);
  node.position.copy(start).add(distance);
}

export default function TransformGizmo() {
  const id = useEditor(activeIdOf);
  const tool = useEditor((state) => state.tool);
  const space = useEditor((state) => state.space);
  const snap = useEditor((state) => state.snap);
  const playing = usePlayback((state) => state.playing);
  const canEdit = useScene(
    (state) => !!id && isVisible(state, id) && !isLocked(state, id),
  );
  const hasMotion = useScene((state) => !!id && !!state.objects[id]?.motion);
  const isViewed = useEditor(
    (state) => state.view === "camera" && id === viewedCameraId(),
  );
  const isMoved = useIsMoved(id);
  const isEditingMotion = useSequenceView((state) => state.handle !== null);
  const node = useNode(id);
  const drag = useRef<Drag | null>(null);

  if (!id || !node || !canEdit || tool === "select") return null;
  // The view cannot hold on to the camera that it looks through.
  if (playing || isViewed) return null;
  // The timeline decides about this place, so a drag would have no effect.
  if (isMoved || isEditingMotion) return null;

  const usesGrid = snap.enabled && snap.target === "grid";

  function startDrag() {
    viewportRuntime.gizmoPressed = true;
    if (!id || !node || tool === "select") return;
    beginPointerGesture(describeTransform(toolTransforms[tool]));

    const scene = useScene.getState();
    const top = topLevelOf(scene, useEditor.getState().selectedIds);
    // A selected parent already moves its children.
    const others = top.includes(id) ? top.filter((item) => item !== id) : [];
    node.updateWorldMatrix(true, false);

    drag.current = {
      position: node.position.clone(),
      inverse: node.matrixWorld.clone().invert(),
      others: others.flatMap((otherId) => {
        const other = getNode(otherId);
        if (!other || isLocked(scene, otherId)) return [];
        if (isMovedByTimeline(otherId)) return [];
        other.updateWorldMatrix(true, false);
        return [
          { id: otherId, node: other, world: other.matrixWorld.clone() },
        ];
      }),
    };
  }

  function applyDrag() {
    if (!id || !node || !drag.current) return;
    const { position, inverse, others } = drag.current;

    if (tool === "translate" && snap.enabled) {
      snapPosition(node, position, hasMotion);
    }
    if (tool === "scale") {
      node.scale.max(new Vector3(MIN_SCALE, MIN_SCALE, MIN_SCALE));
    }

    const changes = new Map([[id, readTransform(node)]]);
    if (others.length > 0) {
      node.updateWorldMatrix(true, false);
      const change = node.matrixWorld.clone().multiply(inverse);
      for (const other of others) {
        const local = new Matrix4()
          .copy(other.node.parent?.matrixWorld ?? new Matrix4())
          .invert()
          .multiply(change)
          .multiply(other.world);
        changes.set(other.id, matrixToTransform(local));
      }
    }
    setTransforms(changes);
  }

  return (
    <TransformControls
      ref={fixOrthographicView}
      object={node}
      mode={tool}
      // The world grid only makes sense along the world axes.
      space={tool === "translate" && usesGrid ? "world" : space}
      size={0.85}
      rotationSnap={snap.enabled ? (snap.angle * Math.PI) / 180 : null}
      scaleSnap={snap.enabled ? snap.scale : null}
      onMouseDown={startDrag}
      onObjectChange={applyDrag}
      onMouseUp={() => {
        drag.current = null;
      }}
    />
  );
}
