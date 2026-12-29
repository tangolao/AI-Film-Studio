import type { ModelAsset } from "../assets/types";
import { applySetup } from "../lighting/changes";
import { aimedLight, lightingPresets, worldWith } from "../lighting/presets";
import { withTimePreset } from "../lighting/timeOfDay";
import type { LightingSetup } from "../lighting/types";
import { defaultShadow, newWorld } from "../lighting/values";
import { createId, createModelObject, createEmptyScene } from "../scene/factory";
import { insertObject } from "../scene/operations";
import type { SceneData, Vector } from "../scene/types";
import { createViewpointShot, type Shot } from "../types/studio";
import {
  hideMaterial,
  paintMaterial,
  withStudioFloor,
} from "./templateMaterials";

/* Ready scenes made of the starter models and normal lights. */

type Place = {
  /** The file of a starter model. */
  file: string;
  name?: string;
  position?: Vector;
  /** In degrees around the vertical axis. */
  turn?: number;
  scale?: number;
  clip?: string;
  /** Names of materials that become invisible. */
  hidden?: string[];
  /** New colors for materials, by their name. */
  colors?: Record<string, string>;
};

export type SceneRecipe = {
  objects: Place[];
  setup: LightingSetup;
  change?: (scene: SceneData) => SceneData;
  shots: Shot[];
  /** Adds cinematic cameras, and shots that use them. */
  film?: (scene: SceneData) => SceneData;
};

function shot(name: string, position: Vector, target: Vector) {
  return createViewpointShot(createId(), name, position, target);
}

/** The people and furniture that both living rooms share. */
export function livingRoom(hidden: string[] = []): Place[] {
  return [
    { file: "living-room.glb", hidden },
    { file: "sofa.glb", position: [-0.9, 0, -1.55] },
    { file: "table.glb", position: [0.9, 0, 0.35], scale: 0.8 },
    { file: "chair.glb", position: [1.75, 0, 0.7], turn: -115 },
    { file: "bookshelf.glb", position: [1.35, 0, -2.2] },
    { file: "lamp.glb", position: [0.45, 0, -2] },
    {
      file: "person-parts.glb",
      name: "Person",
      position: [-0.15, 0, 0.35],
      turn: 25,
      clip: "Wave",
    },
    {
      file: "cat-parts.glb",
      name: "Cat",
      position: [-1.35, 0, 0.55],
      turn: 35,
      clip: "Idle",
    },
  ];
}

const roomShots = [
  shot("Wide", [4.3, 2.5, 5.2], [-0.2, 0.95, -0.4]),
  shot("Person", [0.9, 1.45, 3.1], [-0.15, 1.15, 0.2]),
  shot("Cat", [-0.6, 0.6, 2.7], [-1.35, 0.35, 0.5]),
];

const gardenObjects: Place[] = [
  { file: "garden.glb" },
  { file: "tree.glb", position: [-2.6, 0, -1.4] },
  { file: "tree.glb", name: "Small tree", position: [3, 0, -2.2], scale: 0.8 },
  { file: "pine.glb", position: [-4.2, 0, -3.4] },
  {
    file: "person-parts.glb",
    name: "Person",
    position: [0.35, 0, 0.3],
    turn: 20,
    clip: "Wave",
  },
  {
    file: "cat-parts.glb",
    name: "Cat",
    position: [-0.8, 0, 0.8],
    turn: 40,
    clip: "Walk",
  },
];

const gardenShots = [
  shot("Wide", [4.6, 2.3, 7], [-0.2, 1.1, -0.3]),
  shot("Friends", [1, 1.2, 3.9], [-0.15, 0.85, 0.4]),
  shot("Low", [-2.6, 0.45, 3.4], [0, 1, 0]),
];

const portrait = lightingPresets.find(({ id }) => id === "three-point");

export const cinematicScenes = {
  "cozy-room": {
    objects: livingRoom(),
    shots: roomShots,
    setup: {
      exposure: 1,
      world: worldWith({
        background: { color: "#c9b59c" },
        ambient: { color: "#ffe6c8", groundColor: "#7c5a40", intensity: 0.75 },
        sun: { enabled: false },
        reflections: { source: "room", intensity: 0.4 },
      }),
      lights: [
        aimedLight("spot", "Afternoon light", [3.6, 4.2, 3.4], [-0.5, 0.4, -0.3], {
          kelvin: 4300,
          intensity: 170,
          angle: 0.62,
          penumbra: 0.7,
          shadow: { radius: 5 },
        }),
        aimedLight("point", "Lamp light", [0.45, 1.6, -1.85], [0.45, 0, -1.85], {
          kelvin: 2600,
          intensity: 9,
          distance: 7,
        }),
        aimedLight("area", "Window light", [-0.9, 1.6, -2.35], [-0.7, 0.9, 0.5], {
          kelvin: 6500,
          intensity: 3,
          width: 1.6,
          height: 1.2,
        }),
      ],
    },
  },
  "night-room": {
    // The bright panel behind the window would hide the night and the moon.
    objects: livingRoom(["sky glow"]),
    shots: roomShots,
    setup: {
      exposure: 1.15,
      world: worldWith(
        {
          background: { intensity: 1.6 },
          ambient: {
            color: "#5c72ad",
            groundColor: "#241c22",
            intensity: 0.75,
          },
          sun: { enabled: false },
          reflections: { source: "sky", intensity: 0.4 },
        },
        withTimePreset(newWorld, "night"),
      ),
      lights: [
        aimedLight("spot", "Moonlight", [-3.1, 4.1, -6.4], [-0.1, 0, -0.1], {
          color: "#9fbcff",
          intensity: 480,
          angle: 0.22,
          penumbra: 0.3,
          shadow: { radius: 2, far: 30, resolution: 2048 },
        }),
        aimedLight("point", "Lamp light", [0.45, 1.6, -1.8], [0.45, 0, -1.8], {
          kelvin: 2300,
          intensity: 8,
          distance: 8,
          shadow: { radius: 4, bias: -0.002 },
        }),
        aimedLight("spot", "Soft front light", [3.4, 2.8, 4], [-0.3, 0.9, 0], {
          color: "#a3aedb",
          intensity: 75,
          angle: 0.6,
          penumbra: 1,
        }),
      ],
    },
  },
  "character-studio": {
    objects: [
      { file: "person-parts.glb", name: "Person", clip: "Idle" },
    ],
    shots: [
      shot("Full body", [0, 1.3, 4.8], [0, 0.9, 0]),
      shot("Portrait", [0.5, 1.55, 2], [0, 1.42, 0]),
      shot("Side", [3.6, 1.4, 1.2], [0, 1, 0]),
    ],
    setup: portrait?.setup ?? { lights: [], world: newWorld, exposure: 1 },
    change: withStudioFloor,
  },
  garden: {
    objects: gardenObjects,
    shots: gardenShots,
    setup: {
      exposure: 0.9,
      world: worldWith(
        {
          sun: { shadow: { ...defaultShadow, size: 9, radius: 2.5 } },
          ambient: { intensity: 0.9 },
          reflections: { intensity: 0.6 },
          fog: { mode: "exponential", density: 0.008 },
        },
        withTimePreset(newWorld, "morning"),
      ),
      lights: [],
    },
  },
  "golden-garden": {
    objects: gardenObjects,
    shots: gardenShots,
    setup: {
      exposure: 1,
      world: worldWith(
        {
          sun: {
            // The trees on the left must not shade the characters.
            azimuth: 52,
            shadow: { ...defaultShadow, size: 11, radius: 3, far: 80 },
          },
          reflections: { intensity: 0.55 },
          fog: { mode: "exponential", density: 0.014 },
        },
        withTimePreset(newWorld, "golden"),
      ),
      lights: [],
    },
  },
} satisfies Record<string, SceneRecipe>;

/** Builds a scene. The models must already be in the library. */
export function buildScene(
  recipe: SceneRecipe,
  models: Map<string, ModelAsset>,
): SceneData {
  let scene = createEmptyScene();
  for (const place of recipe.objects) {
    const asset = models.get(place.file);
    if (!asset) throw new Error(`The model ${place.file} is missing.`);
    const object = createModelObject(asset);
    object.name = place.name ?? asset.name;
    const { position = [0, 0, 0], turn = 0, scale = 1 } = place;
    object.transform = {
      position,
      rotation: [0, (turn * Math.PI) / 180, 0],
      scale: [scale, scale, scale],
    };
    const clip = asset.model.clips.find(({ name }) => name === place.clip);
    object.animation = clip ? { clip: clip.name, speed: 1, loop: true } : null;
    scene = insertObject(scene, object);
    for (const name of place.hidden ?? []) {
      scene = hideMaterial(scene, object.id, asset, name);
    }
    for (const [name, color] of Object.entries(place.colors ?? {})) {
      scene = paintMaterial(scene, object.id, asset, name, { color }, name);
    }
  }
  scene = recipe.change?.(scene) ?? scene;
  const { scene: lit } = applySetup(scene, recipe.setup, "Scene", {
    center: [0, 0, 0],
    replaceLights: false,
  });
  const plain: SceneData = {
    ...lit,
    film: {
      activeCameraId: null,
      // Every project gets its own shots.
      shots: recipe.shots.map((item) => ({ ...item, id: createId() })),
    },
  };
  return recipe.film?.(plain) ?? plain;
}
