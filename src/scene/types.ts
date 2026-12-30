/*
 * The scene model. Everything in this file is plain JSON data, so a scene can
 * be saved, copied, or compared. Three.js objects never go in here. They live
 * in runtime.ts and are created again from this data.
 */

import type { CameraData, FilmSettings } from "../cinema/types";
import type { LightSettings, WorldSettings } from "../lighting/types";
import type {
  MaterialId,
  ObjectMaterials,
  SceneMaterial,
} from "../materials/types";
import type { RenderSettings } from "../rendering/types";
import type { SequenceData } from "../sequence/types";

export type ObjectId = string;
export type Vector = [number, number, number];

export type Transform = {
  position: Vector;
  /** Euler angles in radians, in XYZ order. */
  rotation: Vector;
  scale: Vector;
};

export type TransformKey = keyof Transform;

export const primitiveKinds = [
  "cube",
  "sphere",
  "cylinder",
  "cone",
  "plane",
  "torus",
] as const;

export type PrimitiveKind = (typeof primitiveKinds)[number];

/** Points to a model. Library assets are imported files, see assets/types.ts. */
export type AssetReference =
  | { source: "builtin"; id: "skimmer" }
  | { source: "library"; id: string };

/** The animation clip that an object plays along the timeline. */
export type ClipSettings = { clip: string; speed: number; loop: boolean };

/** Procedural movement between an object and its parent. */
export type MotionId = "hover";

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type ObjectType =
  | "primitive"
  | "group"
  | "model"
  | "light"
  | "camera";

export type SceneObject = {
  id: ObjectId;
  name: string;
  type: ObjectType;
  /** The shape of a primitive. */
  geometry: PrimitiveKind | null;
  /** The source of a model. */
  asset: AssetReference | null;
  /** Changed materials. Other parts show their original material. */
  materials: ObjectMaterials;
  /** The settings of a light. */
  light: LightSettings | null;
  /** The settings of a cinematic camera. */
  camera: CameraData | null;
  castShadow: boolean;
  receiveShadow: boolean;
  motion: MotionId | null;
  animation: ClipSettings | null;
  transform: Transform;
  visible: boolean;
  locked: boolean;
  parentId: ObjectId | null;
  childIds: ObjectId[];
  metadata: Record<string, JsonValue>;
};

export const environmentPresets = ["river", "empty"] as const;
export type EnvironmentPreset = (typeof environmentPresets)[number];

export type EnvironmentSettings = WorldSettings & {
  /** The scenery that the studio generates. */
  preset: EnvironmentPreset;
  /** The base height of the hover motion. */
  altitude: number;
};

/** The project file around the scene has the schema version. */
export type SceneData = {
  objects: Record<ObjectId, SceneObject>;
  materials: Record<MaterialId, SceneMaterial>;
  rootIds: ObjectId[];
  environment: EnvironmentSettings;
  render: RenderSettings;
  /** The shots and the main camera. */
  film: FilmSettings;
  /** Tracks, clips, and markers over the shots. */
  sequence: SequenceData;
};
