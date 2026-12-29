import {
  Armchair,
  Box,
  Building2,
  Car,
  Package,
  PawPrint,
  PersonStanding,
  Trees,
  Mountain,
  CircleDot,
  Image,
  type LucideIcon,
} from "lucide-react";
import type { AssetCategory, AssetRecord } from "../../assets/types";

export const categoryIcons: Record<AssetCategory, LucideIcon> = {
  characters: PersonStanding,
  animals: PawPrint,
  environments: Mountain,
  buildings: Building2,
  furniture: Armchair,
  props: Package,
  vehicles: Car,
  nature: Trees,
  uncategorized: Box,
};

export function categoryName(category: string) {
  return category[0].toUpperCase() + category.slice(1);
}

export function assetIcon(asset: AssetRecord): LucideIcon {
  if (asset.type === "texture") return Image;
  return asset.type === "material" ? CircleDot : categoryIcons[asset.category];
}

/** A short text about the kind of an asset, such as "Animals". */
export function assetKind(asset: AssetRecord): string {
  if (asset.type === "model") return categoryName(asset.category);
  if (asset.type === "material") return `Material, ${asset.group}`;
  const { width, height } = asset.texture;
  return `Texture, ${width} × ${height}`;
}
