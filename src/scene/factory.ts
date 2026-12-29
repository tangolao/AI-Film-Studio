import type { AssetRecord } from "../assets/types";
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
    material: null,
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
    material: { color: "#c9c5bd", roughness: 0.6, metalness: 0 },
  });
}

/** Places a library asset in the scene. The model file is not copied. */
export function createModelObject({ id, name, model }: AssetRecord): SceneObject {
  return createObject({
    name,
    type: "model",
    asset: { source: "library", id },
    animation: model.clips[0]
      ? { clip: model.clips[0].name, speed: 1, loop: true }
      : null,
  });
}

export function createGroup(): SceneObject {
  return createObject({ name: "Group", type: "group" });
}

export function createEmptyScene(): SceneData {
  return {
    objects: {},
    rootIds: [],
    environment: { preset: "empty", sunlight: 3, altitude: 1.1 },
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
    rootIds: [skimmer.id],
    environment: { preset: "river", sunlight: 3, altitude: 1.1 },
  };
}
