import { parseAssetRecord } from "../assets/schema";
import { canTarget } from "../cinema/changes";
import { parseCamera, parseFilm } from "../cinema/schema";
import { createCameraData } from "../cinema/values";
import { parseLight, parseTransform, parseWorld } from "../lighting/schema";
import { lightTypes } from "../lighting/types";
import {
  createLightSettings,
  riverWorld,
  studioWorld,
} from "../lighting/values";
import { parseObjectMaterials, parseSceneMaterial } from "../materials/schema";
import { parseRender } from "../rendering/schema";
import { defaultRender } from "../rendering/settings";
import {
  environmentPresets,
  primitiveKinds,
  type AssetReference,
  type ClipSettings,
  type EnvironmentSettings,
  type MotionId,
  type SceneData,
  type SceneObject,
} from "../scene/types";
import { checkTrackObjects, parseSequence } from "../sequence/schema";
import { emptySequence } from "../sequence/values";
import { orthographicViews } from "../store/useEditorStore";
import {
  anyText,
  choice,
  date,
  fail,
  flag,
  id,
  list,
  metadata,
  number,
  record,
  SchemaError,
  text,
  vector,
} from "./checks";
import { migrateProject } from "./migrations";
import { PROJECT_FORMAT, SCHEMA_VERSION, type Project } from "./types";

/*
 * Checks unknown data and builds a clean project from it. Nothing from a file
 * reaches the scene without passing these checks.
 */

export type ParseResult =
  | {
      ok: true;
      project: Project;
      /** Problems that were solved by leaving something out. */
      warnings: string[];
    }
  | { ok: false; reason: "invalid" | "unsupported"; message: string };

const MAX_OBJECTS = 50_000;
const MAX_DEPTH = 200;

function assetReference(value: unknown, path: string): AssetReference {
  const data = record(value, path);
  const source = choice(data.source, ["builtin", "library"], `${path}.source`);
  return source === "library"
    ? { source, id: id(data.id, `${path}.id`) }
    : { source, id: choice(data.id, ["skimmer"], `${path}.id`) };
}

function clipSettings(value: unknown, path: string): ClipSettings {
  const data = record(value, path);
  return {
    clip: anyText(data.clip, `${path}.clip`),
    speed: number(data.speed, `${path}.speed`, 0, 20),
    loop: flag(data.loop, `${path}.loop`),
  };
}

/**
 * Reads settings that have good start values. Wrong data must not lock the user
 * out of a whole film, so the start values replace it.
 */
function readOr<T>(read: () => T, fallback: () => T, warnings: string[]): T {
  try {
    return read();
  } catch (error) {
    if (!(error instanceof SchemaError)) throw error;
    warnings.push(error.message);
    return fallback();
  }
}

/** Keeps at least the type of a light with wrong settings. */
function lightSettings(value: unknown, path: string, warnings: string[]) {
  return readOr(
    () => parseLight(value, path),
    () => {
      const type = (value as { type?: unknown } | null)?.type;
      return createLightSettings(
        lightTypes.find((item) => item === type) ?? "point",
      );
    },
    warnings,
  );
}

function environmentSettings(
  value: unknown,
  path: string,
  warnings: string[],
): EnvironmentSettings {
  const data = record(value, path);
  const preset = choice(data.preset, environmentPresets, `${path}.preset`);
  return {
    ...readOr(
      () => parseWorld(data, path),
      () => (preset === "river" ? riverWorld : studioWorld),
      warnings,
    ),
    preset,
    altitude: number(data.altitude, `${path}.altitude`, -1000, 1000),
  };
}

function sceneObject(
  value: unknown,
  path: string,
  warnings: string[],
): SceneObject {
  const data = record(value, path);
  const type = choice(data.type, ["primitive", "group", "model", "light", "camera"], `${path}.type`);
  const parentId = data.parentId;

  return {
    id: id(data.id, `${path}.id`),
    name: text(data.name, `${path}.name`),
    type,
    geometry:
      type === "primitive"
        ? choice(data.geometry, primitiveKinds, `${path}.geometry`)
        : null,
    asset:
      type === "model" ? assetReference(data.asset, `${path}.asset`) : null,
    materials: parseObjectMaterials(data.materials, `${path}.materials`),
    light:
      type === "light"
        ? lightSettings(data.light, `${path}.light`, warnings)
        : null,
    camera:
      type === "camera"
        ? readOr(
            () => parseCamera(data.camera, `${path}.camera`),
            createCameraData,
            warnings,
          )
        : null,
    castShadow: flag(data.castShadow, `${path}.castShadow`),
    receiveShadow: flag(data.receiveShadow, `${path}.receiveShadow`),
    motion:
      data.motion === null
        ? null
        : choice<MotionId>(data.motion, ["hover"], `${path}.motion`),
    animation:
      data.animation === null
        ? null
        : clipSettings(data.animation, `${path}.animation`),
    transform: parseTransform(data.transform, `${path}.transform`),
    visible: flag(data.visible, `${path}.visible`),
    locked: flag(data.locked, `${path}.locked`),
    parentId: parentId === null ? null : id(parentId, `${path}.parentId`),
    childIds: list(data.childIds, `${path}.childIds`, id),
    metadata: metadata(data.metadata, `${path}.metadata`),
  };
}

/** Every object must be in the tree exactly once, under the right parent. */
function checkHierarchy({ objects, rootIds }: SceneData) {
  const seen = new Set<string>();

  function visit(ids: string[], parentId: string | null, depth: number) {
    if (depth > MAX_DEPTH) fail("scene", "is nested too deeply");
    for (const childId of ids) {
      const path = `scene.objects.${childId}`;
      if (!Object.hasOwn(objects, childId)) fail(path, "is missing");
      if (seen.has(childId)) fail(path, "is in the hierarchy more than once");
      seen.add(childId);
      const object = objects[childId];
      if (object.parentId !== parentId) fail(path, "has the wrong parent");
      visit(object.childIds, childId, depth + 1);
    }
  }

  visit(rootIds, null, 0);
  // Objects in a loop can never be reached from the top.
  const lost = Object.keys(objects).find((key) => !seen.has(key));
  if (lost) fail(`scene.objects.${lost}`, "is not connected to the scene");
}

/**
 * Reads the materials. A wrong material must not lock the user out of a whole
 * film, so it is left out and its objects show their original material.
 */
function readMaterials(value: unknown, warnings: string[]) {
  const materials: SceneData["materials"] = {};
  const entries = Object.entries(record(value, "scene.materials"));
  if (entries.length > MAX_OBJECTS) {
    fail("scene.materials", "has too many materials");
  }
  for (const [key, item] of entries) {
    try {
      const path = `scene.materials.${key}`;
      const material = parseSceneMaterial(item, path);
      if (material.id !== key) fail(`${path}.id`, "is different");
      materials[key] = material;
    } catch (error) {
      if (!(error instanceof SchemaError)) throw error;
      warnings.push(error.message);
    }
  }
  return materials;
}

/** Removes links to materials that do not exist. */
function checkMaterials(scene: SceneData, warnings: string[]) {
  for (const object of Object.values(scene.objects)) {
    const kept = Object.entries(object.materials).filter(([, materialId]) =>
      Object.hasOwn(scene.materials, String(materialId)),
    );
    if (kept.length === Object.keys(object.materials).length) continue;
    warnings.push(`A material of ${object.name} is missing.`);
    object.materials = Object.fromEntries(kept);
  }
}

/** Removes links to objects and cameras that are missing or not possible. */
function checkCameras(scene: SceneData, warnings: string[]) {
  const isCamera = (cameraId: string | null) =>
    !!cameraId &&
    Object.hasOwn(scene.objects, cameraId) &&
    scene.objects[cameraId].camera !== null;

  for (const { id: cameraId, name, camera } of Object.values(scene.objects)) {
    if (!camera) continue;
    const { target, focus } = camera;
    const canUse = (objectId: string) =>
      Object.hasOwn(scene.objects, objectId) &&
      canTarget(scene, cameraId, objectId);
    if (target.type === "object" && !canUse(target.objectId)) {
      warnings.push(`The target of ${name} is missing.`);
      camera.target = { type: "none" };
      camera.follow = false;
    }
    if (focus.mode === "object" && !canUse(focus.objectId)) {
      warnings.push(`The focus object of ${name} is missing.`);
      camera.focus = { mode: "manual" };
    }
  }
  const { film } = scene;
  for (const shot of film.shots) {
    if (shot.cameraId === null || isCamera(shot.cameraId)) continue;
    warnings.push(`The camera of ${shot.name} is missing.`);
    shot.cameraId = null;
  }
  if (!isCamera(film.activeCameraId)) film.activeCameraId = null;
}

function sceneData(value: unknown, warnings: string[]): SceneData {
  const data = record(value, "scene");
  const entries = Object.entries(record(data.objects, "scene.objects"));
  if (entries.length > MAX_OBJECTS) fail("scene.objects", "has too many objects");

  const scene: SceneData = {
    objects: Object.fromEntries(
      entries.map(([key, item]) => {
        const object = sceneObject(item, `scene.objects.${key}`, warnings);
        if (object.id !== key) fail(`scene.objects.${key}.id`, "is different");
        return [key, object];
      }),
    ),
    materials: readMaterials(data.materials, warnings),
    rootIds: list(data.rootIds, "scene.rootIds", id),
    environment: environmentSettings(
      data.environment,
      "scene.environment",
      warnings,
    ),
    render: readOr(
      () => parseRender(data.render, "scene.render"),
      () => defaultRender,
      warnings,
    ),
    film: parseFilm(data.film, "scene.film"),
    sequence: readOr(
      () => parseSequence(data.sequence, "scene.sequence", warnings),
      () => emptySequence,
      warnings,
    ),
  };
  checkHierarchy(scene);
  checkMaterials(scene, warnings);
  checkCameras(scene, warnings);
  checkTrackObjects(
    scene.sequence,
    (objectId) => Object.hasOwn(scene.objects, objectId),
    warnings,
  );
  return scene;
}

function currentProject(
  data: Record<string, unknown>,
  warnings: string[],
): Project {
  const camera = record(data.camera, "camera");
  const timeline = record(data.timeline, "timeline");
  const scene = sceneData(data.scene, warnings);

  return {
    format: PROJECT_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    id: id(data.id, "id"),
    name: text(data.name, "name"),
    createdAt: date(data.createdAt, "createdAt"),
    modifiedAt: date(data.modifiedAt, "modifiedAt"),
    scene,
    assets: list(data.assets, "assets", parseAssetRecord),
    camera: {
      view: choice(
        camera.view,
        ["perspective", "camera", ...orthographicViews],
        "camera.view",
      ),
      cameraId: Object.hasOwn(scene.objects, String(camera.cameraId))
        ? String(camera.cameraId)
        : null,
      position: vector(camera.position, "camera.position"),
      target: vector(camera.target, "camera.target"),
    },
    timeline: {
      playbackSpeed: number(
        timeline.playbackSpeed,
        "timeline.playbackSpeed",
        0.05,
        20,
      ),
      loop: flag(timeline.loop, "timeline.loop"),
    },
    metadata: metadata(data.metadata, "metadata"),
  };
}

export function parseProject(value: unknown): ParseResult {
  try {
    const data = record(value, "The file");
    if (data.format !== PROJECT_FORMAT) {
      fail("The file", "is not an AI Film Studio project");
    }
    const version = data.schemaVersion;
    if (!Number.isInteger(version) || (version as number) < 1) {
      fail("schemaVersion", "must be a whole number above 0");
    }
    if ((version as number) > SCHEMA_VERSION) {
      return {
        ok: false,
        reason: "unsupported",
        message: `This project uses version ${version}, but this studio only supports up to version ${SCHEMA_VERSION}. Update the studio to open it.`,
      };
    }
    const warnings: string[] = [];
    const project = currentProject(migrateProject(data), warnings);
    return { ok: true, project, warnings };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, reason: "invalid", message };
  }
}

/** Reads the text of a project file. */
export function parseProjectText(content: string): ParseResult {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return {
      ok: false,
      reason: "invalid",
      message: "The file is not valid JSON.",
    };
  }
  return parseProject(value);
}
