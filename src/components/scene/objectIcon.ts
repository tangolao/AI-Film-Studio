import { Folder, Rocket, type LucideIcon } from "lucide-react";
import { getCommand } from "../../commands/commands";
import type { SceneObject } from "../../scene/types";

export function objectIcon({ type, geometry }: SceneObject): LucideIcon {
  if (geometry) return getCommand(`add.${geometry}`).Icon;
  return type === "group" ? Folder : Rocket;
}

export function objectTypeName({ type, geometry }: SceneObject): string {
  if (geometry) return getCommand(`add.${geometry}`).label;
  return type === "group" ? "Group" : "Model";
}
