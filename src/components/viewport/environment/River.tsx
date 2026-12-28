import { memo } from "react";

/** The river, banks, and trees. This scenery is generated and not editable. */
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

export default memo(River);
