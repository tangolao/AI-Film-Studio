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
  Globe,
  Image,
  SunMedium,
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

const typeIcons = {
  texture: Image,
  material: CircleDot,
  hdri: Globe,
  lighting: SunMedium,
};

export function categoryName(category: string) {
  return category[0].toUpperCase() + category.slice(1);
}

export function assetIcon(asset: AssetRecord): LucideIcon {
  if (asset.type === "model") return categoryIcons[asset.category];
  return typeIcons[asset.type];
}

/** A short text about the kind of an asset, such as "Animals". */
export function assetKind(asset: AssetRecord): string {
  if (asset.type === "model") return categoryName(asset.category);
  if (asset.type === "material") return `Material, ${asset.group}`;
  if (asset.type === "lighting") {
    const { length } = asset.setup.lights;
    return `Lighting, ${length} ${length === 1 ? "light" : "lights"}`;
  }
  const { width, height } = asset.texture;
  return `${asset.type === "hdri" ? "HDR image" : "Texture"}, ${width} × ${height}`;
}
