import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3, type Group } from "three";
import { isVisible } from "../../../scene/hierarchy";
import { getNode } from "../../../scene/runtime";
import type { ObjectId } from "../../../scene/types";
import { useScene } from "../../../store/useSceneStore";

const scale = new Vector3();

/** A soft circle on the water that follows the craft in world space. */
export default function SkimmerShadow({ id }: { id: ObjectId }) {
  const ref = useRef<Group>(null);

  useFrame(() => {
    const node = getNode(id);
    const shadow = ref.current;
    if (!node || !shadow) return;

    shadow.visible = isVisible(useScene.getState(), id);
    node.getWorldPosition(shadow.position);
    shadow.position.y = -0.03;
    node.getWorldScale(scale);
    shadow.scale.set(scale.x, 1, scale.z);
  });

  return (
    <group ref={ref}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.55, 32]} />
        <meshBasicMaterial transparent opacity={0.3} color="#08212c" />
      </mesh>
    </group>
  );
}
