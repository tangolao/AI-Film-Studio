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
  Plane,
  Raycaster,
  Sphere,
  TOUCH,
  Vector2,
  Vector3,
  type Object3D,
  type OrthographicCamera as OrthographicCameraObject,
  type PerspectiveCamera as PerspectiveCameraObject,
} from "three";
import type { Viewpoint } from "../../cinema/types";
import { partOfMesh } from "../../materials/binder";
import { getNode, viewportRuntime } from "../../scene/runtime";
import type { ObjectId } from "../../scene/types";
import { visibleAt } from "../../sequence/evaluate";
import CinemaView from "./CinemaView";
import { poseOfView } from "./poseOfView";
import { useEditor, type OrthographicView } from "../../store/useEditorStore";
import type { MotionHandle } from "../../store/useSequenceView";
import { usePlayback, useShotIndex } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { useShots } from "../../store/useTimelineStore";
import { prefersReducedMotion } from "../../utils/motion";

type Controls = ComponentRef<typeof OrbitControls>;

const FOCUS: [number, number, number] = [0, 1, 0];
const FOCUS_POINT = new Vector3(...FOCUS);
const START: [number, number, number] = [5, 3, 7];

const GROUND = new Plane(new Vector3(0, 1, 0));
const MAX_DROP = 200;

// The river scenery ends here. Other scenes can hold large environments.
const RIVER_DISTANCE = 30;
const MAX_DISTANCE = 400;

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
  const isRiver = useScene((state) => state.environment.preset === "river");
  const shotIndex = useShotIndex();
  const shot = useShots()[shotIndex];
  // Only a new place moves the editor camera, and never a new name. A shot
  // with a cinematic camera leaves the editor camera alone.
  const shotView = shot.cameraId ? null : JSON.stringify(shot.viewpoint);
  const get = useThree((state) => state.get);

  const [perspective, setPerspective] =
    useState<PerspectiveCameraObject | null>(null);
  const [orthographic, setOrthographic] =
    useState<OrthographicCameraObject | null>(null);
  const perspectiveControls = useRef<Controls>(null);
  const orthographicControls = useRef<Controls>(null);
  const animation = useRef<gsap.core.Animation | null>(null);
  const lastView = useRef(view);
  /** The shot and reset number that a saved camera was used for. */
  const usedSavedCamera = useRef<string | null>(null);

  const isPerspective = view === "perspective";
  const isOrthographic = !isPerspective && view !== "camera";

  // Fly to the camera position of the current shot.
  useLayoutEffect(() => {
    const target = perspectiveControls.current?.target;
    if (!perspective || !target) return;

    // A project that was just opened starts at its saved camera.
    const flightKey = `${shot.id}-${reset}`;
    const { savedCamera } = viewportRuntime;
    if (savedCamera) {
      viewportRuntime.savedCamera = null;
      usedSavedCamera.current = flightKey;
      perspective.position.set(...savedCamera.position);
      target.set(...savedCamera.target);
      perspective.lookAt(target);
      return;
    }
    // React can run this effect twice in development.
    if (usedSavedCamera.current === flightKey) return;
    usedSavedCamera.current = null;

    if (!shotView) return;
    const viewpoint = JSON.parse(shotView) as Viewpoint;
    const [x, y, z] = viewpoint.position;
    const [targetX, targetY, targetZ] = viewpoint.target;
    const flight = gsap
      .timeline({
        defaults: { duration: 1.8, ease: "power2.inOut" },
        onUpdate: () => {
          perspective.lookAt(target);
        },
      })
      .to(perspective.position, { x, y, z }, 0)
      // Panning moves the orbit target, so it must return with the camera.
      .to(target, { x: targetX, y: targetY, z: targetZ }, 0);

    animation.current = flight;
    return () => {
      flight.kill();
    };
  }, [perspective, shot.id, shotView, reset]);

  // Place the orthographic camera when the view changes.
  useLayoutEffect(() => {
    const previous = lastView.current;
    lastView.current = view;
    const controls = orthographicControls.current;
    if (view === "perspective" || view === "camera") return;
    if (!orthographic || !controls) return;

    if (previous === "perspective" || previous === "camera") {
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
      const current = useEditor.getState().view;
      return current === "perspective" || current === "camera"
        ? perspectiveControls.current
        : orthographicControls.current;
    }

    /** Points the ray at a position in the browser window. */
    function aim(clientX: number, clientY: number) {
      const { camera, gl } = get();
      const box = gl.domElement.getBoundingClientRect();
      raycaster.setFromCamera(
        new Vector2(
          ((clientX - box.left) / box.width) * 2 - 1,
          1 - ((clientY - box.top) / box.height) * 2,
        ),
        camera,
      );
    }

    function hitAt(clientX: number, clientY: number) {
      aim(clientX, clientY);
      const scene = useScene.getState();
      const { time } = usePlayback.getState();
      // Icons are drawn over everything, so they come first.
      const { marks } = viewportRuntime;
      const [mark] = raycaster.intersectObjects([...marks], true);
      const lightId = objectIdOf(mark?.object ?? null);
      if (lightId) return { id: lightId, mesh: mark.object };

      const roots = scene.rootIds.flatMap((id) => getNode(id) ?? []);
      for (const { object } of raycaster.intersectObjects(roots, true)) {
        const id = objectIdOf(object);
        // Three.js also finds hidden objects, so skip them here.
        if (id && visibleAt(scene, id, time)) return { id, mesh: object };
      }
      return null;
    }

    viewportRuntime.api = {
      groundPoint(clientX, clientY) {
        aim(clientX, clientY);
        const point = raycaster.ray.intersectPlane(GROUND, new Vector3());
        // Near the horizon, the ground is too far away to be useful.
        return point && point.distanceTo(raycaster.ray.origin) < MAX_DROP
          ? point.toArray()
          : null;
      },

      pickMotion(clientX, clientY) {
        aim(clientX, clientY);
        const targets: Object3D[] = [];
        viewportRuntime.motionMarks?.traverse((item) => {
          if (item.userData.motionHandle) targets.push(item);
        });
        const [hit] = raycaster.intersectObjects(targets, true);
        let item: Object3D | null = hit?.object ?? null;
        for (; item; item = item.parent) {
          const { motionHandle } = item.userData;
          if (motionHandle) return motionHandle as MotionHandle;
        }
        return null;
      },

      pick(clientX, clientY) {
        return hitAt(clientX, clientY)?.id ?? null;
      },

      pickPart(clientX, clientY) {
        const hit = hitAt(clientX, clientY);
        return hit && { objectId: hit.id, part: partOfMesh(hit.mesh) };
      },

      frame(ids) {
        // A cinematic camera stays where it is, so go back to the free camera.
        if (useEditor.getState().view === "camera") {
          useEditor.getState().update({ view: "perspective" });
        }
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

      getCamera() {
        const controls = perspectiveControls.current;
        return {
          position: controls?.object.position.toArray() ?? START,
          target: controls?.target.toArray() ?? FOCUS,
        };
      },

      setCamera(position, target) {
        const controls = perspectiveControls.current;
        if (!controls) return;
        animation.current?.kill();
        controls.object.position.set(...position);
        controls.target.set(...target);
        controls.update();
      },

      getTarget() {
        if (useEditor.getState().view === "camera") {
          return poseOfView().pivot.toArray();
        }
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
        makeDefault={isOrthographic}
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
          maxDistance={isRiver ? RIVER_DISTANCE : MAX_DISTANCE}
          maxPolarAngle={Math.PI * 0.49}
          onStart={stopAnimation}
        />
      )}
      {orthographic && (
        <OrbitControls
          ref={orthographicControls}
          camera={orthographic}
          makeDefault={isOrthographic}
          enabled={isOrthographic}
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
      <CinemaView />
    </>
  );
}
