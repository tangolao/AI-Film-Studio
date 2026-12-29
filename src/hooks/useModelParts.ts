import { useEffect, useMemo, useState } from "react";
import { acquireModel, releaseModel } from "../assets/modelCache";
import { describeParts, type ModelParts } from "../materials/parts";
import { primitiveParts } from "../materials/primitives";
import type { SceneObject } from "../scene/types";
import { useAsset, useFileProblem } from "../store/useAssetStore";

/** Lists the meshes and original materials of an object, or null while loading. */
export function useModelParts(object?: SceneObject): ModelParts | null {
  const geometry = object?.geometry;
  const assetId =
    object?.asset?.source === "library" ? object.asset.id : null;
  const asset = useAsset(assetId);
  const problem = useFileProblem(asset);
  const hash =
    asset?.type === "model" && !problem ? asset.fileHash : null;
  const [loaded, setLoaded] = useState<{
    hash: string;
    parts: ModelParts;
  } | null>(null);

  useEffect(() => {
    if (!hash) return;
    let isActive = true;
    acquireModel(hash).then(
      ({ scene }) => {
        if (isActive) setLoaded({ hash, parts: describeParts(scene) });
      },
      () => {},
    );
    return () => {
      isActive = false;
      releaseModel(hash);
    };
  }, [hash]);

  const primitive = useMemo(
    () => (geometry ? primitiveParts(geometry) : null),
    [geometry],
  );
  if (primitive) return primitive;
  // Never show the parts of the last model.
  return loaded && loaded.hash === hash ? loaded.parts : null;
}
