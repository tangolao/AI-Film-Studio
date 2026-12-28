import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import {
  OrbitControls,
  OrthographicCamera,
  PerspectiveCamera,
} from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import gsap from "gsap";
import {
  Box3,
  MOUSE,
  Raycaster,
  Sphere,
  TOUCH,
  Vector2,
  Vector3,
  type Object3D,
  type OrthographicCamera as OrthographicCameraObject,
  type PerspectiveCamera as PerspectiveCameraObject,
} from "three";
import { isVisible } from "../../scene/hierarchy";
import { getNode, viewportRuntime } from "../../scene/runtime";
import type { ObjectId } from "../../scene/types";
import { useEditor, type OrthographicView } from "../../store/useEditorStore";
import { usePlayback } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { shotAt, shots } from "../../types/studio";
import { prefersReducedMotion } from "../../utils/motion";

type Controls = ComponentRef<typeof OrbitControls>;

// The point that every shot looks at.
const FOCUS: [number, number, number] = [0, 1, 0];
const FOCUS_POINT = new Vector3(...FOCUS);
const START: [number, number, number] = [5, 3, 7];

const FAR_AWAY = 100;
const VISIBLE_UNITS = 10;

const viewDirections: Record<OrthographicView, Vector3> = {
  front: new Vector3(0, 0, 1),
  back: new Vector3(0, 0, -1),
  left: new Vector3(-1, 0, 0),
  right: new Vector3(1, 0, 0),
  // The small Z value tells the controls which side is up.
  top: new Vector3(0, 1, 0.00001),
};

/** Finds the scene object that a mesh belongs to. */
function objectIdOf(object: Object3D | null): ObjectId | null {
  for (let item = object; item; item = item.parent) {
    if (item.userData.objectId) return item.userData.objectId as ObjectId;
  }
  return null;
}

function measureObjects(ids: ObjectId[]) {
  const box = new Box3();
  for (const id of ids) {
    const node = getNode(id);
    if (!node) continue;
    node.updateWorldMatrix(true, true);
    box.expandByObject(node);
    // Empty groups have no size, so include their position.
    box.expandByPoint(new Vector3().setFromMatrixPosition(node.matrixWorld));
  }
  return box.isEmpty() ? null : box.getBoundingSphere(new Sphere());
}

/**
 * Owns the perspective camera for shots and the orthographic camera for the
 * front, back, side, and top views. Each camera has its own controls, so the
 * perspective view stays the same after a visit to another view.
 */
export default function CameraRig() {
  const view = useEditor((state) => state.view);
  const reset = useEditor((state) => state.cameraReset);
  const shot = usePlayback((state) => shotAt(state.time));
  const get = useThree((state) => state.get);

  const [perspective, setPerspective] =
    useState<PerspectiveCameraObject | null>(null);
  const [orthographic, setOrthographic] =
    useState<OrthographicCameraObject | null>(null);
  const perspectiveControls = useRef<Controls>(null);
  const orthographicControls = useRef<Controls>(null);
  const animation = useRef<gsap.core.Animation | null>(null);
  const lastView = useRef(view);

  const isPerspective = view === "perspective";

  // Fly to the camera position of the current shot.
  useLayoutEffect(() => {
    const target = perspectiveControls.current?.target;
    if (!perspective || !target) return;

    const [x, y, z] = shots[shot].eye;
    const flight = gsap
      .timeline({
        defaults: { duration: 1.8, ease: "power2.inOut" },
        onUpdate: () => {
          perspective.lookAt(target);
        },
      })
      .to(perspective.position, { x, y, z }, 0)
      // Panning moves the orbit target, so it must return with the camera.
      .to(target, { x: FOCUS[0], y: FOCUS[1], z: FOCUS[2] }, 0);

    animation.current = flight;
    return () => {
      flight.kill();
    };
  }, [perspective, shot, reset]);

  // Place the orthographic camera when the view changes.
  useLayoutEffect(() => {
    const previous = lastView.current;
    lastView.current = view;
    const controls = orthographicControls.current;
    if (view === "perspective" || !orthographic || !controls) return;

    if (previous === "perspective") {
      controls.target.copy(perspectiveControls.current?.target ?? FOCUS_POINT);
      const { width, height } = get().size;
      orthographic.zoom = Math.min(width, height) / VISIBLE_UNITS;
      orthographic.updateProjectionMatrix();
    }
    orthographic.position
      .copy(viewDirections[view])
      .multiplyScalar(FAR_AWAY)
      .add(controls.target);
    controls.update();
  }, [view, orthographic, get]);

  // Share the live camera with commands and with selection.
  useEffect(() => {
    const raycaster = new Raycaster();

    function activeControls() {
      return useEditor.getState().view === "perspective"
        ? perspectiveControls.current
        : orthographicControls.current;
    }

    viewportRuntime.api = {
      pick(clientX, clientY) {
        const { camera, gl } = get();
        const box = gl.domElement.getBoundingClientRect();
        raycaster.setFromCamera(
          new Vector2(
            ((clientX - box.left) / box.width) * 2 - 1,
            1 - ((clientY - box.top) / box.height) * 2,
          ),
          camera,
        );

        const scene = useScene.getState();
        const roots = scene.rootIds.flatMap((id) => getNode(id) ?? []);
        for (const hit of raycaster.intersectObjects(roots, true)) {
          const id = objectIdOf(hit.object);
          // Three.js also finds hidden objects, so skip them here.
          if (id && isVisible(scene, id)) return id;
        }
        return null;
      },

      frame(ids) {
        const sphere = measureObjects(ids);
        const controls = activeControls();
        if (!sphere || !controls) return;

        const { size } = get();
        const radius = Math.max(0.5, sphere.radius) * 1.15;
        const camera = controls.object;
        const direction = camera.position
          .clone()
          .sub(controls.target)
          .normalize();
        const target = sphere.center;
        const duration = prefersReducedMotion() ? 0 : 0.6;

        animation.current?.kill();
        const move = gsap.timeline({
          defaults: { duration, ease: "power2.inOut" },
          onUpdate: () => {
            camera.lookAt(controls.target);
          },
        });

        let distance = FAR_AWAY;
        if ("isPerspectiveCamera" in camera) {
          const { fov, aspect } = camera as PerspectiveCameraObject;
          const halfAngle = (fov * Math.PI) / 360;
          const narrow = Math.atan(Math.tan(halfAngle) * Math.min(1, aspect));
          distance = Math.min(controls.maxDistance, radius / Math.sin(narrow));
        } else {
          const zoom = Math.min(size.width, size.height) / (radius * 2);
          move.to(camera, {
            zoom,
            onUpdate: () => {
              (camera as OrthographicCameraObject).updateProjectionMatrix();
            },
          });
        }

        const { x, y, z } = target.clone().addScaledVector(direction, distance);
        move
          .to(camera.position, { x, y, z }, 0)
          .to(
            controls.target,
            { x: target.x, y: target.y, z: target.z },
            0,
          );
        animation.current = move;
      },

      getTarget() {
        return activeControls()?.target.toArray() ?? FOCUS;
      },
    };

    return () => {
      animation.current?.kill();
      viewportRuntime.api = null;
    };
  }, [get]);

  // Moving the camera by hand stops a running camera animation.
  const stopAnimation = () => animation.current?.kill();

  return (
    <>
      <PerspectiveCamera
        ref={setPerspective}
        makeDefault={isPerspective}
        position={START}
        fov={44}
        near={0.1}
        far={1000}
      />
      <OrthographicCamera
        ref={setOrthographic}
        makeDefault={!isPerspective}
        near={0.1}
        far={FAR_AWAY * 2}
      />
      {perspective && (
        <OrbitControls
          ref={perspectiveControls}
          camera={perspective}
          makeDefault={isPerspective}
          enabled={isPerspective}
          target={FOCUS}
          enableDamping
          dampingFactor={0.08}
          minDistance={0.8}
          maxDistance={30}
          maxPolarAngle={Math.PI * 0.49}
          onStart={stopAnimation}
        />
      )}
      {orthographic && (
        <OrbitControls
          ref={orthographicControls}
          camera={orthographic}
          makeDefault={!isPerspective}
          enabled={!isPerspective}
          enableRotate={false}
          enableDamping={false}
          minZoom={8}
          maxZoom={600}
          mouseButtons={{
            LEFT: MOUSE.PAN,
            MIDDLE: MOUSE.DOLLY,
            RIGHT: MOUSE.PAN,
          }}
          touches={{ ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_PAN }}
          onStart={stopAnimation}
        />
      )}
    </>
  );
}
