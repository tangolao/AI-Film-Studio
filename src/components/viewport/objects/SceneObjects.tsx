import { useCallback, useRef } from "react";
import type { ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { motionOffset } from "../../../scene/motion";
import { registerNode } from "../../../scene/runtime";
import type { MotionId, ObjectId } from "../../../scene/types";
import { usePlayback } from "../../../store/usePlaybackStore";
import { useScene } from "../../../store/useSceneStore";
import ModelInstance from "./ModelInstance";
import PrimitiveMesh from "./PrimitiveMesh";
import SkimmerModel from "./SkimmerModel";
import SkimmerShadow from "./SkimmerShadow";

function MotionGroup({
  motion,
  children,
}: {
  motion: MotionId;
  children: ReactNode;
}) {
  const ref = useRef<Group>(null);

  useFrame(() => {
    const { time } = usePlayback.getState();
    const { altitude } = useScene.getState().environment;
    ref.current?.position.set(...motionOffset(motion, time, altitude));
  });

  return <group ref={ref}>{children}</group>;
}

/** Draws one object and its children. It renders only when its data changes. */
function SceneObjectNode({ id }: { id: ObjectId }) {
  const object = useScene((state) => state.objects[id]);
  const connect = useCallback(
    (node: Group | null) => (node ? registerNode(id, node) : undefined),
    [id],
  );
  if (!object) return null;

  const { transform, geometry, material, asset, motion, animation } = object;
  const node = (
    <group
      ref={connect}
      position={transform.position}
      rotation={transform.rotation}
      scale={transform.scale}
      visible={object.visible}
    >
      {geometry && material && (
        <PrimitiveMesh kind={geometry} material={material} />
      )}
      {asset?.source === "builtin" && <SkimmerModel />}
      {asset?.source === "library" && (
        <ModelInstance assetId={asset.id} animation={animation} />
      )}
      {object.childIds.map((childId) => (
        <SceneObjectNode key={childId} id={childId} />
      ))}
    </group>
  );

  return motion ? <MotionGroup motion={motion}>{node}</MotionGroup> : node;
}

function Shadow({ id }: { id: ObjectId }) {
  const isSkimmer = useScene(
    (state) => state.objects[id]?.asset?.source === "builtin",
  );
  return isSkimmer && <SkimmerShadow id={id} />;
}

export default function SceneObjects() {
  const rootIds = useScene((state) => state.rootIds);
  const objects = useScene((state) => state.objects);

  return (
    <>
      {rootIds.map((id) => (
        <SceneObjectNode key={id} id={id} />
      ))}
      {Object.keys(objects).map((id) => (
        <Shadow key={id} id={id} />
      ))}
    </>
  );
}
