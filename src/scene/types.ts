/*
 * The scene model. Everything in this file is plain JSON data, so a scene can
 * be saved, copied, or compared. Three.js objects never go in here. They live
 * in runtime.ts and are created again from this data.
 */

export type ObjectId = string;
export type Vector = [number, number, number];

export type Transform = {
  position: Vector;
  /** Euler angles in radians, in XYZ order. */
  rotation: Vector;
  scale: Vector;
};

export type TransformKey = keyof Transform;

export type Material = {
  color: string;
  roughness: number;
  metalness: number;
};

export const primitiveKinds = [
  "cube",
  "sphere",
  "cylinder",
  "cone",
  "plane",
  "torus",
] as const;

export type PrimitiveKind = (typeof primitiveKinds)[number];

/** Points to a model. Imported GLB files can become another source later. */
export type AssetReference = { source: "builtin"; id: "skimmer" };

/** Procedural movement between an object and its parent. */
export type MotionId = "hover";

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type ObjectType = "primitive" | "group" | "model";

export type SceneObject = {
  id: ObjectId;
  name: string;
  type: ObjectType;
  /** The shape of a primitive. */
  geometry: PrimitiveKind | null;
  /** The source of a model. */
  asset: AssetReference | null;
  /** Models bring their own materials, so this is only set for primitives. */
  material: Material | null;
  motion: MotionId | null;
  transform: Transform;
  visible: boolean;
  locked: boolean;
  parentId: ObjectId | null;
  childIds: ObjectId[];
  metadata: Record<string, JsonValue>;
};

export type EnvironmentSettings = {
  preset: "river";
  sunlight: number;
  /** The base height of the hover motion. */
  altitude: number;
};

export type SceneData = {
  version: 1;
  objects: Record<ObjectId, SceneObject>;
  rootIds: ObjectId[];
  environment: EnvironmentSettings;
};
