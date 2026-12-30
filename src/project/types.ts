import type { AssetRecord } from "../assets/types";
import type { JsonValue, ObjectId, SceneData, Vector } from "../scene/types";
import type { View } from "../store/useEditorStore";

/*
 * The project file. It is plain JSON data and is the same in IndexedDB and in
 * exported files. When its shape changes, increase SCHEMA_VERSION and add a
 * step to migrations.ts.
 */

export const PROJECT_FORMAT = "ai-film-studio-project";
export const SCHEMA_VERSION = 6;

export type CameraSettings = {
  view: View;
  /** The camera of the camera view. Null shows the film. */
  cameraId: ObjectId | null;
  /** The free perspective camera at the time of saving. */
  position: Vector;
  target: Vector;
};

export type TimelineSettings = {
  playbackSpeed: number;
  /** Starts again at the end of the playback range. */
  loop: boolean;
};

export type Project = {
  format: typeof PROJECT_FORMAT;
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  name: string;
  /** ISO 8601 dates. */
  createdAt: string;
  modifiedAt: string;
  scene: SceneData;
  /**
   * Describes the library assets that the scene uses. The model files are not in
   * here. They are in the asset storage or in a project package.
   */
  assets: AssetRecord[];
  camera: CameraSettings;
  timeline: TimelineSettings;
  metadata: Record<string, JsonValue>;
};

/** The short description that the project browser shows. */
export type ProjectInfo = Pick<
  Project,
  "id" | "name" | "createdAt" | "modifiedAt"
> & {
  objectCount: number;
};
