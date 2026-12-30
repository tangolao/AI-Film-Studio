import { Component, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AnimationClip, PropertyBinding, type Object3D } from "three";
import { useShallow } from "zustand/react/shallow";
import {
  createInstance,
  disposeInstance,
  type ModelCopy,
} from "../../../assets/instance";
import { acquireModel, releaseModel } from "../../../assets/modelCache";
import { AssetFileError } from "../../../assets/storage";
import type { ModelAsset } from "../../../assets/types";
import { refreshShadows } from "../../../lighting/shadowUpdates";
import { bindMaterials } from "../../../materials/binder";
import type { ObjectId } from "../../../scene/types";
import { animationLayers, type PoseLayer } from "../../../sequence/evaluate";
import { PosePlayer } from "../../../sequence/player";
import { useFrameUpdate } from "../../../sequence/runtime";
import {
  useAsset,
  useAssets,
  useFileProblem,
} from "../../../store/useAssetStore";
import { useScene } from "../../../store/useSceneStore";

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

/** Loads the models that other objects bring for their animations. */
function useForeignClips(assetIds: string[]) {
  const [clips, setClips] = useState<ReadonlyMap<string, AnimationClip[]>>(
    new Map(),
  );
  const key = assetIds.join();
  const records = useAssets((state) => state.records);
  const hashes = key
    .split(",")
    .flatMap((id) => {
      const asset = records[id];
      return asset?.type === "model" ? [`${id}:${asset.fileHash}`] : [];
    })
    .join();

  useEffect(() => {
    let isActive = true;
    const sources = hashes === "" ? [] : hashes.split(",");
    for (const source of sources) {
      const [id, hash] = source.split(":");
      acquireModel(hash).then(
        (model) => {
          if (!isActive) return;
          setClips((known) => new Map(known).set(id, model.clips));
        },
        // The timeline shows that the file of this clip is missing.
        () => {},
      );
    }
    return () => {
      isActive = false;
      for (const source of sources) releaseModel(source.split(":")[1]);
    };
  }, [hashes]);

  return clips;
}

/** Another model can have bones that this one does not have. */
function fitClip(clip: AnimationClip, root: Object3D) {
  const tracks = clip.tracks.filter(({ name }) => {
    const { nodeName } = PropertyBinding.parseTrackName(name);
    return PropertyBinding.findNode(root, nodeName) !== null;
  });
  return tracks.length === clip.tracks.length
    ? clip
    : new AnimationClip(clip.name, clip.duration, tracks);
}

/**
 * Shows the pose of the timeline. Without tracks, it is the clip of the object
 * itself at the time of the film. Every frame is repeatable.
 */
function ClipPlayer({
  copy,
  objectId,
  assetId,
}: {
  copy: ModelCopy;
  objectId: ObjectId;
  assetId: string;
}) {
  const foreignIds = useScene(
    useShallow(({ sequence }) => [
      ...new Set(
        sequence.tracks
          .filter((track) => track.objectId === objectId)
          .flatMap((track) => track.clips)
          .flatMap((clip) =>
            clip.kind === "animation" && clip.source.assetId !== assetId
              ? [clip.source.assetId]
              : [],
          ),
      ),
    ]),
  );
  const foreign = useForeignClips(foreignIds);
  const player = useRef<PosePlayer | null>(null);
  const fitted = useRef(new Map<AnimationClip, AnimationClip>());

  useLayoutEffect(() => {
    const next = new PosePlayer(copy.scene);
    player.current = next;
    fitted.current = new Map();
    refreshShadows();
    return () => {
      player.current = null;
      // This also brings back the pose without animation.
      next.dispose();
    };
  }, [copy]);

  // An animation that just loaded changes the picture.
  useEffect(refreshShadows, [foreign]);

  function findClip({ assetId: source, clip }: PoseLayer) {
    if (source === null || source === assetId) {
      return copy.clips.find(({ name }) => name === clip) ?? null;
    }
    const found = foreign.get(source)?.find(({ name }) => name === clip);
    if (!found) return null;
    let fit = fitted.current.get(found);
    if (!fit) {
      fit = fitClip(found, copy.scene);
      fitted.current.set(found, fit);
    }
    return fit;
  }

  useFrameUpdate((scene, time) => {
    player.current?.apply(animationLayers(scene, objectId, time), findClip);
  });

  return null;
}

type Props = {
  objectId: ObjectId;
  assetId: string;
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
export default function ModelInstance({ objectId, assetId }: Props) {
  const found = useAsset(assetId);
  const asset = found?.type === "model" ? found : undefined;
  return (
    <ModelBoundary
      key={asset?.fileHash}
      fallback={<Placeholder asset={asset} />}
    >
      <Model objectId={objectId} asset={asset} />
    </ModelBoundary>
  );
}

function Model({
  objectId,
  asset,
}: {
  objectId: ObjectId;
  asset?: ModelAsset;
}) {
  const copy = useModelCopy(asset);

  useLayoutEffect(
    () => (copy ? bindMaterials(objectId, copy.scene, false) : undefined),
    [copy, objectId],
  );

  if (!copy || !asset) return <Placeholder asset={asset} />;
  return (
    <>
      {/* The model cache frees the shared parts. */}
      <primitive object={copy.scene} dispose={null} />
      <ClipPlayer copy={copy} objectId={objectId} assetId={asset.id} />
    </>
  );
}
