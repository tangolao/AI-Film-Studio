import { findAsset, useAssets } from "../store/useAssetStore";

/** The file of an HDR image in the library. Broken files count as missing. */
export function findHdriHash(assetId: string): string | null {
  const asset = findAsset(assetId);
  if (asset?.type !== "hdri") return null;
  return useAssets.getState().problems[asset.fileHash] ? null : asset.fileHash;
}
