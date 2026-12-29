import { Mesh, type Material, type Object3D } from "three";
import type { SceneData } from "../scene/types";
import { isVisible } from "../scene/hierarchy";
import type { RenderSettings } from "../rendering/types";
import type { LightSettings, ShadowSettings } from "./types";
import { canCastShadow, qualitySizes } from "./values";

/* What shadows cost, and which meshes take part. */

/**
 * Every shadow needs its own texture, and a graphics card gives a material only
 * 16 of them. More lights could turn textured objects black.
 */
export const MAX_SHADOW_LIGHTS = 6;
export const MANY_SHADOW_LIGHTS = 3;

export function shadowResolution(
  { resolution }: ShadowSettings,
  { shadowQuality }: Pick<RenderSettings, "shadowQuality">,
  limit = Infinity,
) {
  const wanted =
    resolution === "auto" ? qualitySizes[shadowQuality] : resolution;
  return Math.min(limit, wanted);
}

/** All shadows that are on, with the number of maps that each one needs. */
export function activeShadows(scene: SceneData) {
  const { sun } = scene.environment;
  const shadows = Object.values(scene.objects).flatMap(({ id, name, light }) =>
    light && castsShadow(light) && isVisible(scene, id)
      ? [{ name, shadow: light.shadow, maps: light.type === "point" ? 6 : 1 }]
      : [],
  );
  if (sun.enabled && sun.shadow.enabled) {
    shadows.unshift({ name: "Sun", shadow: sun.shadow, maps: 1 });
  }
  return shadows;
}

export function castsShadow({ type, enabled, shadow }: LightSettings) {
  return enabled && shadow.enabled && canCastShadow(type);
}

/** Bytes on the graphics card for all shadow maps of the final image. */
export function shadowMemory(scene: SceneData) {
  return activeShadows(scene).reduce(
    (total, { shadow, maps }) =>
      total + shadowResolution(shadow, scene.render) ** 2 * 4 * maps,
    0,
  );
}

/** Light passes through clear materials, so they throw no shadow. */
function isClear(material: Material) {
  const { transmission = 0 } = material as { transmission?: number };
  return transmission > 0.5 || (material.transparent && material.opacity < 0.5);
}

export function applyShadowFlags(
  meshes: Mesh[],
  castShadow: boolean,
  receiveShadow: boolean,
) {
  for (const mesh of meshes) {
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];
    mesh.castShadow = castShadow && !materials.every(isClear);
    mesh.receiveShadow = receiveShadow;
  }
}

export function meshesIn(root: Object3D): Mesh[] {
  const meshes: Mesh[] = [];
  root.traverse((node) => {
    if (node instanceof Mesh) meshes.push(node);
  });
  return meshes;
}
