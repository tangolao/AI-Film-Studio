import { riverWorld, studioWorld } from "../lighting/values";
import { originalStyle } from "../materials/style";
import { defaultRender } from "../rendering/settings";
import { createId } from "../scene/factory";
import { emptySequence } from "../sequence/values";
import { viewpointFlight } from "../types/studio";
import { SCHEMA_VERSION } from "./types";

export type RawProject = Record<string, unknown>;

/** Changes a project from one schema version to the next one. */
export type Migration = (project: RawProject) => RawProject;

/**
 * The key is the version that a step starts from. For example, step 1 turns a
 * version 1 project into version 2.
 */
export const migrations: Record<number, Migration> = {
  // Version 2 added library assets and animation clips on objects.
  1: (project) => {
    const scene = project.scene as { objects?: Record<string, object> };
    const objects = Object.entries(scene?.objects ?? {}).map(
      ([id, object]) => [id, { ...object, animation: null }],
    );
    return {
      ...project,
      scene: { ...scene, objects: Object.fromEntries(objects) },
      // Version 1 could not import files, so its list was always empty.
      assets: [],
    };
  },
  // Version 3 moved materials out of the objects, so objects can share them.
  2: (project) => {
    const scene = project.scene as {
      objects?: Record<string, { material?: object | null }>;
    };
    const materials: Record<string, object> = {};
    const objects = Object.entries(scene?.objects ?? {}).map(
      ([id, { material, ...object }]) => {
        if (!material) return [id, { ...object, materials: {} }];
        const materialId = createId();
        materials[materialId] = {
          id: materialId,
          name: "Material",
          shared: false,
          style: { ...originalStyle, values: material },
          start: null,
        };
        return [id, { ...object, materials: { "material:0": materialId } }];
      },
    );
    return {
      ...project,
      scene: { ...scene, objects: Object.fromEntries(objects), materials },
    };
  },
  // Version 4 added lights, shadows, the world settings, and render settings.
  // Old projects start without shadows and reflections, so they look the same.
  3: (project) => {
    const scene = project.scene as {
      objects?: Record<string, object>;
      environment?: { preset?: unknown; sunlight?: unknown; altitude?: unknown };
    };
    const { preset, sunlight, altitude } = scene?.environment ?? {};
    const world = preset === "river" ? riverWorld : studioWorld;
    const objects = Object.entries(scene?.objects ?? {}).map(([id, object]) => [
      id,
      { ...object, light: null, castShadow: true, receiveShadow: true },
    ]);
    return {
      ...project,
      scene: {
        ...scene,
        objects: Object.fromEntries(objects),
        environment: {
          ...world,
          sun: { ...world.sun, intensity: sunlight ?? 3 },
          preset,
          altitude,
        },
        render: defaultRender,
      },
    };
  },
  // Version 5 added cinematic cameras. The shots moved into the scene, and keep
  // their place and their flight of 1.8 seconds.
  4: (project) => {
    const scene = project.scene as {
      objects?: Record<string, object>;
      render?: object;
    };
    const { shots, ...timeline } = project.timeline as { shots?: unknown };
    const camera = project.camera as object;
    return {
      ...project,
      scene: {
        ...scene,
        objects: Object.fromEntries(
          Object.entries(scene?.objects ?? {}).map(([id, object]) => [
            id,
            { ...object, camera: null },
          ]),
        ),
        render: {
          ...scene?.render,
          exportSource: "view",
          exportRatio: null,
          exportCustom: { width: 1920, height: 1080 },
        },
        film: {
          activeCameraId: null,
          shots: Array.isArray(shots)
            ? shots.map(({ camera: viewpoint, ...shot }) => ({
                ...shot,
                cameraId: null,
                viewpoint,
                transition: viewpointFlight,
              }))
            : shots,
        },
      },
      timeline,
      camera: { ...camera, cameraId: null },
    };
  },
  // Version 6 added the timeline with tracks. It starts empty. The clip that an
  // object plays stays where it was, as the animation below all tracks, so an
  // old film keeps its look and its timing.
  5: (project) => ({
    ...project,
    scene: { ...(project.scene as object), sequence: emptySequence },
    timeline: { ...(project.timeline as object), loop: false },
  }),
};

/** Runs all steps up to the target version. Throws when a step is missing. */
export function migrateProject(
  project: RawProject,
  steps: Record<number, Migration> = migrations,
  target: number = SCHEMA_VERSION,
): RawProject {
  let current = project;
  let version = project.schemaVersion as number;
  while (version < target) {
    const step = steps[version];
    if (!step) throw new Error(`No migration from version ${version}.`);
    version += 1;
    current = { ...step(structuredClone(current)), schemaVersion: version };
  }
  return current;
}
