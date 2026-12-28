import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, TransformControls } from "@react-three/drei";
import { useEffect, useRef, useLayoutEffect } from "react";
import { Vector3, type Group } from "three";
import { useStudio } from "../../store/useStudioStore";
import { useUi } from "../../store/useUiStore";
import { useViewportMenu } from "../../hooks/useViewportMenu";
import { shots, shotAt } from "../../types/studio";
import ViewportOverlay from "./ViewportOverlay";
import gsap from "gsap";

function Skimmer() {
  const hull = useRef<Group>(null);
  const body = useRef<Group>(null!);
  const shadow = useRef<Group>(null);
  const pose = useStudio((s) => s.pose);
  const mode = useStudio((s) => s.mode);
  const edit = useStudio((s) => s.selected && !s.playing);
  function changed() {
    const { position, rotation, scale } = body.current;
    scale.clampScalar(0.1, 5);
    useStudio.getState().update({
      pose: {
        translate: position.toArray(),
        rotate: [rotation.x, rotation.y, rotation.z],
        scale: scale.toArray(),
      },
    });
  }
  useFrame((_, delta) => {
    useStudio.getState().tick(delta);
    const { time, altitude } = useStudio.getState();
    if (!hull.current) return;
    hull.current.position.set(
      0.48 * Math.sin(time),
      altitude + 0.11 * Math.sin(time * 3),
      0.8 * Math.sin(time * 0.85),
    );
    if (shadow.current)
      shadow.current.position.set(
        hull.current.position.x + pose.translate[0],
        -0.03,
        hull.current.position.z + pose.translate[2],
      );
  });
  return (
    <>
      <group ref={shadow}>
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[pose.scale[0], pose.scale[2], 1]}
        >
          <circleGeometry args={[1.55, 32]} />
          <meshBasicMaterial transparent opacity={0.3} color="#08212c" />
        </mesh>
      </group>
      <group ref={hull}>
        <group
          ref={body}
          position={pose.translate}
          rotation={pose.rotate}
          scale={pose.scale}
          onClick={(e) => {
            e.stopPropagation();
            useStudio.getState().update({ selected: true, playing: false });
          }}
        >
          <Model />
        </group>
      </group>
      {edit && (
        <TransformControls
          object={body}
          mode={mode}
          size={0.85}
          onObjectChange={changed}
        />
      )}
    </>
  );
}

function Model() {
  const hull = useRef<Group>(null);
  useFrame(() => {
    const { time } = useStudio.getState();
    if (hull.current)
      hull.current.rotation.set(
        0.04 * Math.cos(time * 3),
        0.25 * Math.cos(time),
        0.12 * Math.sin(time),
      );
  });
  return (
    <group ref={hull}>
      <mesh scale={[0.86, 0.4, 1.85]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#ff642a" flatShading />
      </mesh>
      <mesh position={[0, 0.29, -0.15]} scale={[0.49, 0.35, 0.9]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#142b3a" flatShading />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.86, 0, -0.18]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.16, 0.28, 2.4, 8]} />
            <meshStandardMaterial color="#ffe8bd" flatShading />
          </mesh>
          <mesh position={[0, 0, -1.2]}>
            <sphereGeometry args={[0.2, 12, 8]} />
            <meshBasicMaterial color="#61fffa" />
          </mesh>
          <mesh position={[0, 0.16, -0.85]} rotation={[0, 0, -side * 0.38]}>
            <boxGeometry args={[0.12, 0.76, 0.48]} />
            <meshStandardMaterial color="#e74c1b" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function River() {
  return (
    <>
      <mesh position={[0, -0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[160, 160]} />
        <meshStandardMaterial color="#286675" roughness={0.35} />
      </mesh>

      {Array.from({ length: 80 }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const z = Math.floor(i / 2) * 1.5 - 30;
        const x = side * (8.5 + 2 * Math.sin(i * 2.4));
        const h = 3 + Math.cos(i * 1.2) * 1.6;
        return (
          <group key={i} position={[x, 0, z]}>
            <mesh position={[0, -0.35, 0]} scale={[3, 1, 2]}>
              <dodecahedronGeometry />
              <meshStandardMaterial color="#375954" flatShading />
            </mesh>
            <mesh position={[0, h / 2, 0]}>
              <coneGeometry args={[1.28, h, 7]} />
              <meshStandardMaterial
                color={i % 3 ? "#184344" : "#266056"}
                flatShading
              />
            </mesh>
          </group>
        );
      })}
      {Array.from({ length: 90 }, (_, i) => (
        <mesh key={i} position={[5.8 * Math.sin(i * 14), -0.04, (i % 30) - 15]}>
          <boxGeometry args={[0.028, 0.01, 0.22 + 0.13 * Math.sin(i)]} />
          <meshBasicMaterial color="#7cb3ac" />
        </mesh>
      ))}
    </>
  );
}

// The point that every shot looks at.
const FOCUS: [number, number, number] = [0, 1, 0];

function Camera({ shot, reset }: { shot: number; reset: number }) {
  const camera = useThree((s) => s.camera);
  const get = useThree((s) => s.get);

  useLayoutEffect(() => {
    const [x, y, z] = shots[shot].eye;

    // Panning moves the orbit target, so it must return with the camera.
    const controls = get().controls as { target?: Vector3 } | null;
    const target = controls?.target ?? new Vector3(...FOCUS);

    const animation = gsap
      .timeline({
        defaults: { duration: 1.8, ease: "power2.inOut" },
        onUpdate: () => {
          camera.lookAt(target);
        },
      })
      .to(camera.position, { x, y, z }, 0)
      .to(target, { x: FOCUS[0], y: FOCUS[1], z: FOCUS[2] }, 0);

    return () => {
      animation.kill();
    };
  }, [camera, get, shot, reset]);

  return (
    <OrbitControls
      makeDefault
      target={FOCUS}
      enableDamping
      dampingFactor={0.08}
      minDistance={3}
      maxDistance={13}
      maxPolarAngle={Math.PI * 0.49}
    />
  );
}

export default function Viewport() {
  const shot = useStudio((s) => shotAt(s.time));
  const reset = useStudio((s) => s.reset);
  const light = useStudio((s) => s.light);
  const fullscreen = useUi((s) => s.fullscreen);
  const menuEvents = useViewportMenu();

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
      {...menuEvents}
    >
      <Canvas
        gl={{ preserveDrawingBuffer: true }}
        dpr={[1, 1.5]}
        camera={{ position: [5, 3, 7], fov: 44 }}
      >
        <color attach="background" args={["#f6d5ae"]} />
        <fog attach="fog" args={["#f6d5ae", 7, 31]} />
        <hemisphereLight
          intensity={1.6}
          color="#fff8ec"
          groundColor="#668f95"
        />
        <directionalLight
          position={[4, 7, 3]}
          intensity={light}
          color="#ffdfad"
        />
        <River />
        <Skimmer />
        <Camera shot={shot} reset={reset} />
      </Canvas>
      <ViewportOverlay />
    </section>
  );
}
