import { useCallback, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import { applyShadowFlags, meshesIn } from "../../../lighting/shadows";
import { motionOffset } from "../../../scene/motion";
import { registerNode } from "../../../scene/runtime";
import type { MotionId, ObjectId } from "../../../scene/types";
import { usePlayback } from "../../../store/usePlaybackStore";
import { useScene } from "../../../store/useSceneStore";
import LightNode from "./LightNode";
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

/** The craft has no editable materials, so its shadows are set here. */
function Skimmer({ id }: { id: ObjectId }) {
  const ref = useRef<Group>(null);
  const castShadow = useScene((state) => state.objects[id]?.castShadow);
  const receiveShadow = useScene((state) => state.objects[id]?.receiveShadow);

  useLayoutEffect(() => {
    if (!ref.current) return;
    applyShadowFlags(meshesIn(ref.current), castShadow, receiveShadow);
  }, [castShadow, receiveShadow]);

  return (
    <group ref={ref}>
      <SkimmerModel />
    </group>
  );
}

/** Draws one object and its children. It renders only when its data changes. */
function SceneObjectNode({ id }: { id: ObjectId }) {
  const object = useScene((state) => state.objects[id]);
  const connect = useCallback(
    (node: Group | null) => (node ? registerNode(id, node) : undefined),
    [id],
  );
  if (!object) return null;

  const { transform, geometry, asset, light, motion, animation } = object;
  const node = (
    <group
      ref={connect}
      position={transform.position}
      rotation={transform.rotation}
      scale={transform.scale}
      visible={object.visible}
    >
      {light && <LightNode settings={light} />}
      {geometry && <PrimitiveMesh id={id} kind={geometry} />}
      {asset?.source === "builtin" && <Skimmer id={id} />}
      {asset?.source === "library" && (
        <ModelInstance objectId={id} assetId={asset.id} animation={animation} />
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
  // A real shadow of the sun takes the place of the soft circle.
  const hasRealShadow = useScene(({ objects, environment: { sun } }) =>
    Boolean(sun.enabled && sun.shadow.enabled && objects[id]?.castShadow),
  );
  return isSkimmer && !hasRealShadow && <SkimmerShadow id={id} />;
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
