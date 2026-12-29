import type { ModelAsset } from "../assets/types";
import type { CameraData } from "../cinema/types";
import { createCameraData } from "../cinema/values";
import type { LightSettings, LightType } from "../lighting/types";
import { newWorld, riverWorld } from "../lighting/values";
import { defaultRender } from "../rendering/settings";
import { defaultShots } from "../types/studio";
import type {
  ObjectId,
  PrimitiveKind,
  SceneData,
  SceneObject,
  Transform,
} from "./types";

export const defaultTransform: Transform = {
  position: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
};

const primitiveNames: Record<PrimitiveKind, string> = {
  cube: "Cube",
  sphere: "Sphere",
  cylinder: "Cylinder",
  cone: "Cone",
  plane: "Plane",
  torus: "Torus",
};

export function createId(): ObjectId {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

/** Returns "Cube", then "Cube 2", "Cube 3", and so on. */
export function uniqueName(data: SceneData, wanted: string): string {
  const names = new Set(Object.values(data.objects).map((item) => item.name));
  if (!names.has(wanted)) return wanted;

  const base = wanted.replace(/ \d+$/, "");
  let number = 2;
  while (names.has(`${base} ${number}`)) number += 1;
  return `${base} ${number}`;
}

function createObject(
  values: Pick<SceneObject, "name" | "type"> & Partial<SceneObject>,
): SceneObject {
  return {
    id: createId(),
    geometry: null,
    asset: null,
    materials: {},
    light: null,
    camera: null,
    castShadow: true,
    receiveShadow: true,
    motion: null,
    animation: null,
    transform: defaultTransform,
    visible: true,
    locked: false,
    parentId: null,
    childIds: [],
    metadata: {},
    ...values,
  };
}

export function createPrimitive(kind: PrimitiveKind): SceneObject {
  return createObject({
    name: primitiveNames[kind],
    type: "primitive",
    geometry: kind,
  });
}

/** Places a library asset in the scene. The model file is not copied. */
export function createModelObject({ id, name, model }: ModelAsset): SceneObject {
  return createObject({
    name,
    type: "model",
    asset: { source: "library", id },
    animation: model.clips[0]
      ? { clip: model.clips[0].name, speed: 1, loop: true }
      : null,
  });
}

const lightNames: Record<LightType, string> = {
  directional: "Directional light",
  point: "Point light",
  spot: "Spot light",
  area: "Area light",
  hemisphere: "Hemisphere light",
  ambient: "Ambient light",
};

export function createLight(
  light: LightSettings,
  name = lightNames[light.type],
): SceneObject {
  return createObject({ name, type: "light", light });
}

export function createCamera(
  camera: CameraData = createCameraData(),
  name = "Camera",
): SceneObject {
  return createObject({ name, type: "camera", camera });
}

export function createGroup(): SceneObject {
  return createObject({ name: "Group", type: "group" });
}

export function createEmptyScene(): SceneData {
  return {
    objects: {},
    materials: {},
    rootIds: [],
    environment: { ...newWorld, preset: "empty", altitude: 1.1 },
    render: defaultRender,
    film: { shots: defaultShots, activeCameraId: null },
  };
}

/** The River Run demonstration scene. */
export function createRiverRunScene(): SceneData {
  const skimmer = createObject({
    id: "skimmer",
    name: "Skimmer",
    type: "model",
    asset: { source: "builtin", id: "skimmer" },
    motion: "hover",
  });

  return {
    objects: { [skimmer.id]: skimmer },
    materials: {},
    rootIds: [skimmer.id],
    environment: { ...riverWorld, preset: "river", altitude: 1.1 },
    render: defaultRender,
    film: { shots: defaultShots, activeCameraId: null },
  };
}
