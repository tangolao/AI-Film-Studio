import { originalStyle } from "../materials/style";
import { createId } from "../scene/factory";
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
