import {
  createEmptyScene,
  createId,
  createRiverRunScene,
} from "../scene/factory";
import type { SceneData } from "../scene/types";
import { defaultShots } from "../types/studio";
import { PROJECT_FORMAT, SCHEMA_VERSION, type Project } from "./types";

export type TemplateId = "empty" | "river";

export const templates: Record<
  TemplateId,
  { label: string; description: string; createScene: () => SceneData }
> = {
  empty: {
    label: "Empty scene",
    description: "A plain space with light and nothing else.",
    createScene: createEmptyScene,
  },
  river: {
    label: "River Run",
    description: "The demo with the river, the Skimmer, and three shots.",
    createScene: createRiverRunScene,
  },
};

export function createProject(template: TemplateId, name: string): Project {
  const now = new Date().toISOString();
  const { position, target } = defaultShots[0].camera;
  return {
    format: PROJECT_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    id: createId(),
    name,
    createdAt: now,
    modifiedAt: now,
    scene: templates[template].createScene(),
    assets: [],
    camera: { view: "perspective", position, target },
    timeline: { shots: defaultShots, playbackSpeed: 1 },
    metadata: { template },
  };
}
