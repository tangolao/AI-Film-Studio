import { useCallback } from "react";
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Mesh,
} from "three";
import { bindMaterials } from "../../../materials/binder";
import { primitiveMaterial } from "../../../materials/primitives";
import type { ObjectId, PrimitiveKind } from "../../../scene/types";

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

type Props = { id: ObjectId; kind: PrimitiveKind };

export default function PrimitiveMesh({ id, kind }: Props) {
  const connect = useCallback(
    (mesh: Mesh | null) => (mesh ? bindMaterials(id, mesh, true) : undefined),
    [id],
  );
  return (
    <mesh
      ref={connect}
      geometry={geometries[kind]}
      material={primitiveMaterial(kind)}
      dispose={null}
    />
  );
}
