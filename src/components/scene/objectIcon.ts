import { Box, Folder, Rocket, type LucideIcon } from "lucide-react";
import { getCommand } from "../../commands/commands";
import type { SceneObject } from "../../scene/types";
import { findAsset } from "../../store/useAssetStore";
import { categoryIcons, categoryName } from "../assets/categories";

export function objectIcon({ type, geometry, asset }: SceneObject): LucideIcon {
  if (geometry) return getCommand(`add.${geometry}`).Icon;
  if (asset?.source === "library") {
    const category = findAsset(asset.id)?.category;
    return category ? categoryIcons[category] : Box;
  }
  return type === "group" ? Folder : Rocket;
}

export function objectTypeName({ type, geometry, asset }: SceneObject): string {
  if (geometry) return getCommand(`add.${geometry}`).label;
  if (asset?.source === "library") {
    const category = findAsset(asset.id)?.category ?? "uncategorized";
    return category === "uncategorized"
      ? "Imported model"
      : `Imported model, ${categoryName(category).toLowerCase()}`;
  }
  return type === "group" ? "Group" : "Model";
}
