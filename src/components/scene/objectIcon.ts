import { Box, Folder, Rocket, type LucideIcon } from "lucide-react";
import { getCommand } from "../../commands/commands";
import type { SceneObject } from "../../scene/types";
import { findAsset } from "../../store/useAssetStore";
import { assetIcon } from "../assets/categories";

export function objectIcon({ type, geometry, asset }: SceneObject): LucideIcon {
  if (geometry) return getCommand(`add.${geometry}`).Icon;
  if (asset?.source === "library") {
    const model = findAsset(asset.id);
    return model ? assetIcon(model) : Box;
  }
  return type === "group" ? Folder : Rocket;
}

export function objectTypeName({ type, geometry, asset }: SceneObject): string {
  if (geometry) return getCommand(`add.${geometry}`).label;
  if (asset?.source === "library") {
    const model = findAsset(asset.id);
    return model?.type === "model" && model.category !== "uncategorized"
      ? `Imported model, ${model.category}`
      : "Imported model";
  }
  return type === "group" ? "Group" : "Model";
}
