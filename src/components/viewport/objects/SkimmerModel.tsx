import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { usePlayback } from "../../../store/usePlaybackStore";

/** The craft from the River Run scene, with its procedural movement. */
export default function SkimmerModel() {
  const hull = useRef<Group>(null);
  useFrame(() => {
    const { time } = usePlayback.getState();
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
