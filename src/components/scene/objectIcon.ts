import { Box, Folder, Rocket, Video, type LucideIcon } from "lucide-react";
import { getCommand, lightIcons } from "../../commands/commands";
import type { SceneObject } from "../../scene/types";
import { findAsset } from "../../store/useAssetStore";
import { assetIcon } from "../assets/categories";

export function objectIcon({
  type,
  geometry,
  asset,
  light,
  camera,
}: SceneObject): LucideIcon {
  if (camera) return Video;
  if (light) return lightIcons[light.type];
  if (geometry) return getCommand(`add.${geometry}`).Icon;
  if (asset?.source === "library") {
    const model = findAsset(asset.id);
    return model ? assetIcon(model) : Box;
  }
  return type === "group" ? Folder : Rocket;
}

export function objectTypeName({
  type,
  geometry,
  asset,
  light,
  camera,
}: SceneObject): string {
  if (camera) return "Cinematic camera";
  if (light) return getCommand(`add.light.${light.type}`).label;
  if (geometry) return getCommand(`add.${geometry}`).label;
  if (asset?.source === "library") {
    const model = findAsset(asset.id);
    return model?.type === "model" && model.category !== "uncategorized"
      ? `Imported model, ${model.category}`
      : "Imported model";
  }
  return type === "group" ? "Group" : "Model";
}
