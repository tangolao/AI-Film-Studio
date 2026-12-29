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
  type LucideIcon,
} from "lucide-react";
import type { AssetCategory } from "../../assets/types";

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
