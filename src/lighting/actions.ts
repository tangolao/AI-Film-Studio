import { createLightingAsset } from "../assets/library";
import { renderLightingThumbnail } from "../assets/lightingThumbnail";
import { edit } from "../history/history";
import { defaultRender } from "../rendering/settings";
import type { EffectName, EffectSettings, RenderSettings } from "../rendering/types";
import { freePosition } from "../scene/actions";
import { createLight, defaultTransform } from "../scene/factory";
import { isLocked, isVisible } from "../scene/hierarchy";
import { matrixToTransform, worldMatrix } from "../scene/matrices";
import { insertObject, patchObject } from "../scene/operations";
import { viewportRuntime } from "../scene/runtime";
import { selectedIds } from "../scene/selection";
import type { ObjectId, SceneData, Vector } from "../scene/types";
import { storageMessage } from "../storage/database";
import { useEditor } from "../store/useEditorStore";
import { usePlayback } from "../store/usePlaybackStore";
import { useProject } from "../store/useProjectStore";
import { useScene } from "../store/useSceneStore";
import { useUi } from "../store/useUiStore";
import { applySetup, lightsOf, readSetup } from "./changes";
import { aimAt, rotationToward } from "./direction";
import {
  activeShadows,
  castsShadow,
  MAX_SHADOW_LIGHTS,
} from "./shadows";
import { withHour, withTimePreset, type TimePreset } from "./timeOfDay";
import type {
  LightKey,
  LightingSetup,
  LightSettings,
  LightType,
  ShadowSettings,
  WorldPart,
  WorldSettings,
} from "./types";
import { createLightSettings, newWorld, riverWorld } from "./values";

/* Everything the user can do with lights, the world, and the final image. */

const notify = (text: string) => useUi.getState().notify(text);

/** False when one more shadow would be too much for the graphics card. */
function hasRoomForShadow(scene: SceneData) {
  if (activeShadows(scene).length < MAX_SHADOW_LIGHTS) return true;
  notify(
    `Only ${MAX_SHADOW_LIGHTS} lights can have shadows. Turn off the shadow of another light first.`,
  );
  return false;
}

/* Lights */

/** Lights with a direction start above the view target and look at it. */
const startOffsets: Partial<Record<LightType, Vector>> = {
  directional: [4, 7, 3],
  spot: [2, 4, 2.5],
  area: [-2, 2.5, 2.5],
};

export function addLight(type: LightType) {
  const scene = useScene.getState();
  const light = createLight(createLightSettings(type));
  const settings = light.light as LightSettings;
  const offset = startOffsets[type];
  if (offset) {
    const [x, , z] = viewportRuntime.api?.getTarget() ?? [0, 0, 0];
    const target: Vector = [x, 0.5, z];
    const position: Vector = [x + offset[0], offset[1], z + offset[2]];
    light.transform = {
      ...defaultTransform,
      position,
      rotation: rotationToward(position, target),
    };
    settings.aimDistance = Math.hypot(
      ...position.map((value, axis) => value - target[axis]),
    );
  } else {
    light.transform = {
      ...defaultTransform,
      position: freePosition(type === "point" ? 2.2 : 3),
    };
  }
  if (castsShadow(settings) && !hasRoomForShadow(scene)) {
    settings.shadow.enabled = false;
  }
  const next = insertObject(scene, light);
  edit(`Add ${next.objects[light.id].name}`, next, { selection: [light.id] });
  useEditor.getState().update({ inspectorTab: "object" });
}

function changeLight(
  id: ObjectId,
  change: (light: LightSettings) => LightSettings,
  label: string,
  mergeKey?: string,
) {
  const scene = useScene.getState();
  const object = scene.objects[id];
  if (!object?.light || isLocked(scene, id)) return;
  const light = change(object.light);
  const next = patchObject(scene, id, { light });
  const isNewShadow = castsShadow(light) && !castsShadow(object.light);
  if (isNewShadow && isVisible(scene, id) && !hasRoomForShadow(scene)) return;
  edit(`${label} of ${object.name}`, next, { mergeKey });
}

export function setLightValues(
  id: ObjectId,
  patch: Partial<Omit<LightSettings, "type" | "shadow">>,
) {
  const keys = Object.keys(patch).join(" and ");
  changeLight(
    id,
    (light) => ({ ...light, ...patch }),
    `Change ${keys}`,
    `${id}.light.${keys}`,
  );
}

export function setLightShadow(id: ObjectId, patch: Partial<ShadowSettings>) {
  const keys = Object.keys(patch).join(" and ");
  changeLight(
    id,
    (light) => ({ ...light, shadow: { ...light.shadow, ...patch } }),
    `Change shadow ${keys}`,
    `${id}.shadow.${keys}`,
  );
}

/** Keeps the values that the new type also uses. Brightness means other things. */
export function setLightType(id: ObjectId, type: LightType) {
  const { intensity, shadow } = createLightSettings(type);
  changeLight(
    id,
    (light) => ({
      ...light,
      type,
      intensity,
      shadow: { ...light.shadow, enabled: shadow.enabled && light.shadow.enabled },
    }),
    "Change type",
  );
}

export function resetLightValue(id: ObjectId, key: LightKey) {
  changeLight(
    id,
    (light) => {
      const start = createLightSettings(light.type);
      // The temperature decides the color, so they reset together.
      const kelvin = key === "color" ? start.kelvin : light.kelvin;
      return { ...light, kelvin, [key]: start[key] };
    },
    `Reset ${key}`,
  );
}

export function resetShadowValue(id: ObjectId, key: keyof ShadowSettings) {
  changeLight(
    id,
    (light) => ({
      ...light,
      shadow: {
        ...light.shadow,
        [key]: createLightSettings(light.type).shadow[key],
      },
    }),
    `Reset shadow ${key}`,
  );
}

/** Brings back all start values. The place and the direction stay. */
export function resetLight(id: ObjectId) {
  changeLight(
    id,
    ({ type, aimDistance }) => createLightSettings(type, { aimDistance }),
    "Reset light",
  );
}

/** Turns a light toward a point in the world. */
export function setLightTarget(id: ObjectId, target: Vector) {
  const scene = useScene.getState();
  const object = scene.objects[id];
  if (!object?.light || isLocked(scene, id)) return;
  const aim = aimAt(scene, id, target, usePlayback.getState().time);
  if (!aim) {
    notify("The target must be away from the light.");
    return;
  }
  edit(
    `Aim ${object.name}`,
    patchObject(scene, id, {
      light: { ...object.light, aimDistance: aim.distance },
      transform: { ...object.transform, rotation: aim.rotation },
    }),
    { mergeKey: `${id}.target` },
  );
}

/** Chooses if an object throws shadows and shows them. */
export function setShadowUse(
  id: ObjectId,
  patch: { castShadow?: boolean; receiveShadow?: boolean },
) {
  const scene = useScene.getState();
  if (!scene.objects[id] || isLocked(scene, id)) return;
  edit(
    `Change shadows of ${scene.objects[id].name}`,
    patchObject(scene, id, patch),
  );
}

/* World */

function changeWorld(
  change: (world: WorldSettings) => WorldSettings,
  label: string,
  mergeKey?: string,
) {
  const scene = useScene.getState();
  const { preset, altitude } = scene.environment;
  const world = change(scene.environment);
  const { sun } = scene.environment;
  const isNewShadow =
    world.sun.enabled &&
    world.sun.shadow.enabled &&
    !(sun.enabled && sun.shadow.enabled);
  if (isNewShadow && !hasRoomForShadow(scene)) return;
  edit(
    label,
    { ...scene, environment: { ...world, preset, altitude } },
    { mergeKey },
  );
}

/** These parts follow the time of day until the user changes them by hand. */
const timeParts: WorldPart[] = ["sky", "sun", "ambient"];

export function setWorld<Part extends WorldPart>(
  part: Part,
  patch: Partial<WorldSettings[Part]>,
) {
  const keys = Object.keys(patch).join(" and ");
  changeWorld(
    (world) => ({
      ...world,
      [part]: { ...world[part], ...patch },
      hour: timeParts.includes(part) ? null : world.hour,
    }),
    `Change ${part} ${keys}`,
    `world.${part}.${keys}`,
  );
}

export function setSunShadow(patch: Partial<ShadowSettings>) {
  const keys = Object.keys(patch).join(" and ");
  changeWorld(
    (world) => ({
      ...world,
      sun: { ...world.sun, shadow: { ...world.sun.shadow, ...patch } },
    }),
    `Change sun shadow ${keys}`,
    `world.sun.shadow.${keys}`,
  );
}

/** The values that a reset goes back to. */
export function startWorld(preset: string): WorldSettings {
  return preset === "river" ? riverWorld : newWorld;
}

export function resetWorld(part: WorldPart) {
  const start = startWorld(useScene.getState().environment.preset);
  changeWorld(
    (world) => ({
      ...world,
      [part]: start[part],
      hour: timeParts.includes(part) ? null : world.hour,
    }),
    `Reset ${part}`,
  );
}

/** Uses an HDR image as background and light, or removes it. */
export function setWorldImage(image: string | null) {
  changeWorld((world) => {
    const { background, reflections } = world;
    if (image) {
      const isFirst = world.image === null;
      return {
        ...world,
        image,
        background: isFirst ? { ...background, mode: "image" } : background,
        reflections: isFirst ? { ...reflections, source: "image" } : reflections,
      };
    }
    return {
      ...world,
      image,
      background:
        background.mode === "image"
          ? { ...background, mode: "color" }
          : background,
      reflections:
        reflections.source === "image"
          ? { ...reflections, source: "studio" }
          : reflections,
    };
  }, image ? "Use HDR image" : "Remove HDR image");
}

export function setHour(hour: number) {
  changeWorld((world) => withHour(world, hour), "Change time of day", "world.hour");
}

export function applyTimePreset(id: TimePreset, name: string) {
  changeWorld((world) => withTimePreset(world, id), `Use ${name.toLowerCase()} light`);
}

/* The final image */

function changeRender(render: RenderSettings, label: string, mergeKey?: string) {
  edit(label, { ...useScene.getState(), render }, { mergeKey });
}

export function setRender(patch: Partial<Omit<RenderSettings, "effects">>) {
  const { render } = useScene.getState();
  const keys = Object.keys(patch).join(" and ");
  changeRender({ ...render, ...patch }, `Change ${keys}`, `render.${keys}`);
}

export function setEffect<Name extends EffectName>(
  name: Name,
  patch: Partial<EffectSettings[Name]>,
) {
  const { render } = useScene.getState();
  const keys = Object.keys(patch).join(" and ");
  changeRender(
    {
      ...render,
      effects: {
        ...render.effects,
        [name]: { ...render.effects[name], ...patch },
      },
    },
    `Change ${name} ${keys}`,
    `render.${name}.${keys}`,
  );
}

export function resetEffect(name: EffectName) {
  setEffect(name, defaultRender.effects[name]);
}

/* Complete lightings */

/** The ground below the selected object, or the center of the scene. */
function setupCenter(scene: SceneData): Vector {
  const id = selectedIds().at(-1);
  const object = id ? scene.objects[id] : undefined;
  if (!object || object.light) return [0, 0, 0];
  const { position } = matrixToTransform(
    worldMatrix(scene, object.id, usePlayback.getState().time),
  );
  return [position[0], 0, position[2]];
}

/** Uses a lighting. Existing lights only go away when the user agrees. */
export async function applyLighting(setup: LightingSetup, name: string) {
  const count = lightsOf(useScene.getState()).length;
  let replaceLights = false;
  if (count > 0) {
    const answer = await useUi.getState().ask({
      title: `Use ${name}`,
      text: `This scene already has ${count === 1 ? "a light" : `${count} lights`}. You can keep ${count === 1 ? "it" : "them"} or replace ${count === 1 ? "it" : "them"}. The sky, sun, fog, and exposure change in both cases, and you can undo it.`,
      actions: [
        { id: "keep", label: "Keep my lights", isPrimary: true },
        { id: "replace", label: "Replace my lights" },
      ],
    });
    if (!answer) return false;
    replaceLights = answer.action === "replace";
  }
  const scene = useScene.getState();
  const { scene: next, groupId } = applySetup(scene, setup, name, {
    center: setupCenter(scene),
    replaceLights,
  });
  // Lights that are gone cannot stay selected.
  const kept = selectedIds().filter((id) => next.objects[id]);
  edit(`Use ${name} lighting`, next, {
    selection: groupId ? [groupId] : kept,
  });
  const shadows = activeShadows(next).length;
  notify(
    shadows > MAX_SHADOW_LIGHTS
      ? `${name} is in the scene. ${shadows} lights have shadows now, which is more than the studio recommends.`
      : `Used ${name}`,
  );
  return true;
}

function currentSetup() {
  const scene = useScene.getState();
  const { time } = usePlayback.getState();
  return readSetup(scene, (id) =>
    matrixToTransform(worldMatrix(scene, id, time)),
  );
}

export async function askSaveLighting() {
  const answer = await useUi.getState().ask({
    title: "Save this lighting",
    text: "Saves all lights, the sky, the sun, the fog, and the exposure, so you can use them in other scenes.",
    input: {
      label: "Lighting name",
      value: `${useProject.getState().name} lighting`.slice(0, 200),
    },
    actions: [{ id: "save", label: "Save lighting", isPrimary: true }],
  });
  if (!answer) return;
  try {
    const setup = currentSetup();
    const { name } = await createLightingAsset(
      { name: answer.text.trim(), setup },
      await renderLightingThumbnail(setup),
    );
    notify(`Saved ${name} in the library`);
  } catch (error) {
    notify(`The lighting was not saved. ${storageMessage(error)}`);
  }
}
