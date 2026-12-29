import { createGroup, createLight, defaultTransform } from "../scene/factory";
import { isLocked } from "../scene/hierarchy";
import { insertObject, removeObjects } from "../scene/operations";
import type { ObjectId, SceneData, Vector } from "../scene/types";
import type { LightingSetup, SetupLight, WorldSettings } from "./types";

/* Pure functions that put lightings into a scene and read them back. */

export function lightsOf({ objects }: SceneData): ObjectId[] {
  return Object.values(objects)
    .filter((object) => object.light)
    .map((object) => object.id);
}

/** Keeps the scenery and the altitude, because they are not light. */
function withWorld(scene: SceneData, setup: LightingSetup): SceneData {
  const { preset, altitude } = scene.environment;
  return {
    ...scene,
    environment: { ...structuredClone(setup.world), preset, altitude },
    render: { ...scene.render, exposure: setup.exposure },
  };
}

/**
 * Adds the lights of a setup in their own group. Lights that are already there
 * only go away when `replaceLights` is true.
 */
export function applySetup(
  scene: SceneData,
  setup: LightingSetup,
  name: string,
  { center, replaceLights }: { center: Vector; replaceLights: boolean },
): { scene: SceneData; groupId: ObjectId | null } {
  let next = withWorld(scene, setup);
  if (replaceLights) next = removeLights(next);
  if (setup.lights.length === 0) return { scene: next, groupId: null };

  const group = createGroup();
  group.name = `${name} lights`;
  group.transform = { ...defaultTransform, position: center };
  group.metadata = { lighting: name };
  next = insertObject(next, group);
  for (const { name: lightName, light, transform } of setup.lights) {
    const object = createLight(structuredClone(light), lightName);
    object.transform = structuredClone(transform);
    next = insertObject(next, object, group.id);
  }
  return { scene: next, groupId: group.id };
}

/** Removes all lights, and the groups that a setup made for them. */
export function removeLights(scene: SceneData): SceneData {
  // Objects inside a light and locked lights must stay.
  const lights = lightsOf(scene).filter(
    (id) =>
      scene.objects[id].childIds.length === 0 && !isLocked(scene, id),
  );
  const next = removeObjects(scene, lights);
  const emptyGroups = Object.values(next.objects).filter(
    ({ type, childIds, metadata }) =>
      type === "group" && childIds.length === 0 && "lighting" in metadata,
  );
  return removeObjects(
    next,
    emptyGroups.map((group) => group.id),
  );
}

/** Collects the light of a scene, so it can be saved and used again. */
export function readSetup(
  scene: SceneData,
  worldTransform: (id: ObjectId) => SetupLight["transform"],
): LightingSetup {
  const world: Partial<SceneData["environment"]> = { ...scene.environment };
  delete world.preset;
  delete world.altitude;
  return structuredClone({
    lights: lightsOf(scene).map((id) => ({
      name: scene.objects[id].name,
      light: scene.objects[id].light as SetupLight["light"],
      transform: worldTransform(id),
    })),
    world: world as WorldSettings,
    exposure: scene.render.exposure,
  });
}

