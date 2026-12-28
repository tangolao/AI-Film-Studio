import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  FrontSide,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
} from "three";
import type { Material, PrimitiveKind } from "../../../scene/types";

// All objects of the same kind share one geometry to save memory.
const geometries: Record<PrimitiveKind, BufferGeometry> = {
  cube: new BoxGeometry(1, 1, 1),
  sphere: new SphereGeometry(0.5, 40, 24),
  cylinder: new CylinderGeometry(0.5, 0.5, 1, 40),
  cone: new ConeGeometry(0.5, 1, 40),
  // The plane and torus lie flat on the ground.
  plane: new PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
  torus: new TorusGeometry(0.5, 0.18, 20, 48).rotateX(Math.PI / 2),
};

type Props = { kind: PrimitiveKind; material: Material };

export default function PrimitiveMesh({ kind, material }: Props) {
  return (
    <mesh geometry={geometries[kind]} dispose={null}>
      <meshStandardMaterial
        color={material.color}
        roughness={material.roughness}
        metalness={material.metalness}
        side={kind === "plane" ? DoubleSide : FrontSide}
      />
    </mesh>
  );
}
