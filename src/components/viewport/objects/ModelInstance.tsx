import { Component, useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { AnimationMixer, LoopOnce, LoopRepeat } from "three";
import {
  createInstance,
  disposeInstance,
  type ModelCopy,
} from "../../../assets/instance";
import { acquireModel, releaseModel } from "../../../assets/modelCache";
import { AssetFileError } from "../../../assets/storage";
import type { ModelAsset } from "../../../assets/types";
import { bindMaterials } from "../../../materials/binder";
import type { ClipSettings, ObjectId } from "../../../scene/types";
import {
  useAsset,
  useAssets,
  useFileProblem,
} from "../../../store/useAssetStore";
import { usePlayback } from "../../../store/usePlaybackStore";

/** Shows where a model belongs while it loads or when its file is missing. */
function Placeholder({ asset }: { asset?: ModelAsset }) {
  const problem = useFileProblem(asset);
  const { min, max } = asset?.model.bounds ?? {
    min: [-0.5, 0, -0.5],
    max: [0.5, 1, 0.5],
  };
  const size = min.map((value, axis) => Math.max(0.01, max[axis] - value));
  const center = min.map((value, axis) => (value + max[axis]) / 2);

  return (
    <mesh position={[center[0], center[1], center[2]]}>
      <boxGeometry args={[size[0], size[1], size[2]]} />
      <meshBasicMaterial
        color={problem || !asset ? "#ff7a6b" : "#c9c5bd"}
        wireframe
      />
    </mesh>
  );
}

/** Loads a copy of a model for one scene object. */
function useModelCopy(asset?: ModelAsset): ModelCopy | null {
  const hash = asset?.fileHash;
  const problem = useFileProblem(asset);
  const [copy, setCopy] = useState<ModelCopy | null>(null);

  useEffect(() => {
    if (!hash || problem) return;
    let isActive = true;
    let instance: ModelCopy | null = null;

    acquireModel(hash).then(
      (model) => {
        if (!isActive) return;
        instance = createInstance(model);
        setCopy(instance);
      },
      (error: unknown) => {
        const reason =
          error instanceof AssetFileError ? error.reason : "damaged";
        useAssets.getState().setProblem(hash, reason);
      },
    );
    return () => {
      isActive = false;
      setCopy(null);
      if (instance) disposeInstance(instance);
      releaseModel(hash);
    };
  }, [hash, problem]);

  return copy;
}

/** Shows a clip at the time of the timeline, so every frame is repeatable. */
function ClipPlayer({
  copy,
  settings,
}: {
  copy: ModelCopy;
  settings: ClipSettings;
}) {
  const { clip: name, speed, loop } = settings;
  const player = useMemo(() => {
    const clip = copy.clips.find((item) => item.name === name);
    if (!clip) return null;
    const mixer = new AnimationMixer(copy.scene);
    const action = mixer.clipAction(clip);
    action.setLoop(loop ? LoopRepeat : LoopOnce, Infinity);
    action.clampWhenFinished = true;
    return { clip, mixer, action };
  }, [copy, name, loop]);

  useEffect(() => {
    if (!player) return;
    player.action.play();
    return () => {
      // This also brings back the pose without animation.
      player.mixer.stopAllAction();
    };
  }, [player]);

  useFrame(() => {
    if (!player) return;
    const { duration } = player.clip;
    const time = usePlayback.getState().time * speed;
    player.action.paused = false;
    player.action.enabled = true;
    player.action.time =
      loop && duration > 0 ? time % duration : Math.min(time, duration);
    player.mixer.update(0);
  });

  return null;
}

type Props = {
  objectId: ObjectId;
  assetId: string;
  animation: ClipSettings | null;
};

/** Keeps the studio open when one model cannot be drawn. */
class ModelBoundary extends Component<{
  fallback: ReactNode;
  children: ReactNode;
}> {
  state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  render() {
    return this.state.hasFailed ? this.props.fallback : this.props.children;
  }
}

/** Draws an imported model from the library. */
export default function ModelInstance({
  objectId,
  assetId,
  animation,
}: Props) {
  const found = useAsset(assetId);
  const asset = found?.type === "model" ? found : undefined;
  return (
    <ModelBoundary
      key={asset?.fileHash}
      fallback={<Placeholder asset={asset} />}
    >
      <Model objectId={objectId} asset={asset} animation={animation} />
    </ModelBoundary>
  );
}

function Model({
  objectId,
  asset,
  animation,
}: {
  objectId: ObjectId;
  asset?: ModelAsset;
  animation: ClipSettings | null;
}) {
  const copy = useModelCopy(asset);

  useLayoutEffect(
    () => (copy ? bindMaterials(objectId, copy.scene, false) : undefined),
    [copy, objectId],
  );

  if (!copy) return <Placeholder asset={asset} />;
  return (
    <>
      {/* The model cache frees the shared parts. */}
      <primitive object={copy.scene} dispose={null} />
      {animation && <ClipPlayer copy={copy} settings={animation} />}
    </>
  );
}
