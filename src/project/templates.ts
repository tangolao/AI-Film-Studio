import { describeAssets } from "../assets/library";
import { requireStarterModels } from "../assets/starterFiles";
import {
  createEmptyScene,
  createId,
  createRiverRunScene,
} from "../scene/factory";
import type { SceneData } from "../scene/types";
import {
  buildReadyScene,
  modelsOf,
  readyScenes,
  type ReadySceneId,
} from "./readyScenes";
import { PROJECT_FORMAT, SCHEMA_VERSION, type Project } from "./types";

/** These scenes need no files, so they are ready at once. */
type SimpleId = "empty" | "river";
export type TemplateId = SimpleId | ReadySceneId;

export const templates: Record<
  TemplateId,
  { label: string; description: string }
> = {
  empty: {
    label: "Empty scene",
    description: "A plain space with light and nothing else.",
  },
  river: {
    label: "River Run",
    description: "The demo with the river, the Skimmer, and three shots.",
  },
  "cozy-room": {
    label: "Cozy living room",
    description: "A person and a cat at home in warm light with soft shadows.",
  },
  "night-room": {
    label: "Night living room",
    description: "Moonlight through the window and a warm lamp.",
  },
  "character-studio": {
    label: "Character studio",
    description: "One person in three-point light on a neutral background.",
  },
  garden: {
    label: "Outdoor garden",
    description: "Trees and grass on a clear morning.",
  },
  "golden-garden": {
    label: "Golden hour garden",
    description: "The garden with a low sun and long shadows.",
  },
  conversation: {
    label: "Two character conversation",
    description: "Six cameras and seven shots, from the room to close-ups.",
  },
  "cat-film": {
    label: "Cat film",
    description: "Two cats with a close-up, a dolly, and an orbit.",
  },
  "portrait-film": {
    label: "Portrait studio film",
    description: "A soft background, and a focus that moves from cat to person.",
  },
  "garden-film": {
    label: "Garden film",
    description: "Golden hour with a crane, an orbit, and a tracking shot.",
  },
  "talk-sequence": {
    label: "Conversation on the timeline",
    description: "30 seconds. Mia and Leo take turns, with dialogue markers.",
  },
  "cats-sequence": {
    label: "Two cats on the move",
    description: "20 seconds. Each cat walks on its own, and cameras follow.",
  },
  "walk-sequence": {
    label: "Walk through the garden",
    description: "15 seconds at golden hour, with a camera that goes along.",
  },
  "light-sequence": {
    label: "Lighting sequence",
    description: "15 seconds. A lamp turns on, and the night gets darker.",
  },
};

function toProject(
  template: TemplateId,
  name: string,
  scene: SceneData,
): Project {
  const now = new Date().toISOString();
  const { position, target } = scene.film.shots[0].viewpoint;
  return {
    format: PROJECT_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    id: createId(),
    name,
    createdAt: now,
    modifiedAt: now,
    scene,
    assets: describeAssets(scene),
    // A film with cameras opens in the film view.
    camera: {
      view: scene.film.activeCameraId ? "camera" : "perspective",
      cameraId: null,
      position,
      target,
    },
    timeline: { playbackSpeed: 1, loop: false },
    metadata: { template },
  };
}

export function createProject(template: SimpleId, name: string): Project {
  const scene =
    template === "river" ? createRiverRunScene() : createEmptyScene();
  return toProject(template, name, scene);
}

/** Creates a project from any template. It first adds the models it needs. */
export async function createFromTemplate(
  template: TemplateId,
  name: string,
): Promise<Project> {
  if (!(template in readyScenes)) {
    return createProject(template as SimpleId, name);
  }
  const id = template as ReadySceneId;
  const scene = buildReadyScene(
    id,
    await requireStarterModels(modelsOf(id)),
  );
  return toProject(template, name, scene);
}
