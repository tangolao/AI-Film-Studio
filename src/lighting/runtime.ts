import {
  AmbientLight,
  DirectionalLight,
  HemisphereLight,
  Object3D,
  PointLight,
  RectAreaLight,
  SpotLight,
  type Light,
  type OrthographicCamera,
  type PerspectiveCamera,
} from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import type { LightSettings, LightType, ShadowSettings } from "./types";

/* Turns light data into Three.js lights. */

let hasAreaLights = false;

export function createThreeLight(type: LightType): Light {
  if (type === "ambient") return new AmbientLight();
  if (type === "hemisphere") {
    const light = new HemisphereLight();
    // Three.js reads "up" from the place of this light, so keep that fixed.
    light.matrixWorldAutoUpdate = false;
    light.matrixWorld.makeTranslation(0, 1, 0);
    return light;
  }
  if (type === "point") return new PointLight();
  if (type === "area") {
    if (!hasAreaLights) RectAreaLightUniformsLib.init();
    hasAreaLights = true;
    return new RectAreaLight();
  }
  const light =
    type === "spot" ? new SpotLight() : new DirectionalLight();
  // Three.js starts these lights one meter up. The scene object has the place.
  light.position.set(0, 0, 0);
  return light;
}

export type ShadowLight = DirectionalLight | PointLight | SpotLight;

/** Applies shadow settings except the resolution, which has its own limits. */
export function applyShadow(
  light: ShadowLight,
  { enabled, bias, radius, strength, size, near, far }: ShadowSettings,
) {
  const { shadow } = light;
  light.castShadow = enabled;
  shadow.bias = bias;
  shadow.radius = radius;
  shadow.intensity = strength;

  const camera = shadow.camera as PerspectiveCamera | OrthographicCamera;
  camera.near = near;
  camera.far = Math.max(near + 0.1, far);
  if ("left" in camera) {
    camera.left = -size;
    camera.right = size;
    camera.top = size;
    camera.bottom = -size;
  }
  camera.updateProjectionMatrix();

  if (!enabled) freeShadowMap(light);
}

function freeShadowMap({ shadow }: ShadowLight) {
  shadow.map?.dispose();
  shadow.map = null;
}

/**
 * Sets the resolution and the normal offset, which depends on it. Returns true
 * when the shadow needs a new map.
 */
export function setShadowResolution(
  light: ShadowLight,
  { normalBias, radius, size }: ShadowSettings,
  resolution: number,
) {
  // Large pixels and soft edges reach farther, which gives a low sun stripes.
  // The user value comes on top of the distance that this needs.
  const pixel = light instanceof DirectionalLight ? (2 * size) / resolution : 0;
  light.shadow.normalBias = normalBias + pixel * (0.5 + radius * 0.5);

  const { mapSize } = light.shadow;
  if (mapSize.width === resolution) return false;
  mapSize.set(resolution, resolution);
  // Three.js makes a new map with the new size.
  freeShadowMap(light);
  return true;
}

const sceneLights = new Map<ShadowLight, ShadowSettings>();

/** The lights of the scene that can have shadows, with their settings. */
export function shadowLights(): ReadonlyMap<ShadowLight, ShadowSettings> {
  return sceneLights;
}

/** Remembers a light while it is in the scene. */
export function registerShadowLight(light: Light, settings: LightSettings) {
  if (canShadow(light)) sceneLights.set(light, settings.shadow);
}

export function removeShadowLight(light: Light) {
  if (canShadow(light)) sceneLights.delete(light);
}

export function canShadow(light: Light): light is ShadowLight {
  return (
    light instanceof DirectionalLight ||
    light instanceof PointLight ||
    light instanceof SpotLight
  );
}

export function applyLight(light: Light, settings: LightSettings) {
  light.visible = settings.enabled;
  light.color.set(settings.color);
  light.intensity = settings.intensity;
  if (light instanceof HemisphereLight) {
    light.groundColor.set(settings.groundColor);
  }
  if (light instanceof PointLight || light instanceof SpotLight) {
    light.distance = settings.distance;
    light.decay = settings.decay;
  }
  if (light instanceof SpotLight) {
    light.angle = settings.angle;
    light.penumbra = settings.penumbra;
  }
  if (light instanceof RectAreaLight) {
    light.width = settings.width;
    light.height = settings.height;
  }
  if (canShadow(light)) applyShadow(light, settings.shadow);
}

/** Gives a light a target in front of it, so it follows its rotation. */
export function createLightTarget(light: Light): Object3D | null {
  if (!(light instanceof DirectionalLight || light instanceof SpotLight)) {
    return null;
  }
  const target = new Object3D();
  target.position.set(0, 0, -1);
  light.target = target;
  return target;
}
