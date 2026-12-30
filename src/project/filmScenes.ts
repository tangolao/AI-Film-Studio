import { Vector3 } from "three";
import { poseToViewpoint, transformForPose } from "../cinema/changes";
import { cameraPose, lookRotation } from "../cinema/evaluate";
import type { CameraData, CameraMove } from "../cinema/types";
import { createCameraData, staticMove } from "../cinema/values";
import { createCamera, createId } from "../scene/factory";
import { insertObject, patchObject } from "../scene/operations";
import type { ObjectId, SceneData, Vector } from "../scene/types";
import {
  cinematicScenes,
  livingRoom,
  type SceneRecipe,
} from "./cinematicScenes";
import { withStudioFloor } from "./templateMaterials";

/*
 * Small films with real cameras, movements, and cuts. They use the starter
 * models and the lights of the other ready scenes, and everything can change.
 */

type CameraPlan = {
  name: string;
  position: Vector;
  lookAt: Vector;
  /** In millimeters. */
  lens: number;
  /** The name of an object that stays in the picture, and a point on it. */
  aimAt?: [name: string, offset: Vector];
  /** The name of an object that stays sharp, and a point on it. */
  sharp?: [name: string, offset: Vector];
  fStop?: number;
  move?: Partial<CameraMove>;
};

type ShotPlan = {
  name: string;
  camera: string;
  duration: number;
  /** Seconds of a flight from the last camera. Without it, the shot cuts. */
  flight?: number;
};

export function idOf({ objects }: SceneData, name: string): ObjectId {
  const object = Object.values(objects).find((item) => item.name === name);
  if (!object) throw new Error(`There is no ${name} in this scene.`);
  return object.id;
}

function withCamera(scene: SceneData, plan: CameraPlan): SceneData {
  const [position, lookAt] = [
    new Vector3(...plan.position),
    new Vector3(...plan.lookAt),
  ];
  const { aimAt, sharp, fStop, move } = plan;
  const values: Partial<CameraData> = {
    focalLength: plan.lens,
    focusDistance: position.distanceTo(lookAt),
    move: { ...staticMove, ...move },
  };
  if (aimAt) {
    values.target = {
      type: "object",
      objectId: idOf(scene, aimAt[0]),
      offset: aimAt[1],
    };
  }
  if (sharp) {
    values.focus = {
      mode: "object",
      objectId: idOf(scene, sharp[0]),
      offset: sharp[1],
    };
  }
  if (fStop) values.depthOfField = { enabled: true, fStop, maxBlur: 0.6 };

  const camera = createCamera(createCameraData(values), plan.name);
  const next = insertObject(scene, camera);
  return patchObject(next, camera.id, {
    transform: transformForPose(
      next,
      camera.id,
      0,
      position,
      lookRotation(position, lookAt),
    ),
  });
}

/** Adds cameras and cuts them together. */
export function withFilm(cameras: CameraPlan[], shots: ShotPlan[]) {
  return (start: SceneData): SceneData => {
    const scene = cameras.reduce(withCamera, start);
    return {
      ...scene,
      film: {
        activeCameraId: idOf(scene, cameras[0].name),
        shots: shots.map(({ name, camera, duration, flight }) => {
          const cameraId = idOf(scene, camera);
          const pose = cameraPose(scene, cameraId, 0);
          return {
            id: createId(),
            name,
            duration,
            cameraId,
            viewpoint: pose
              ? poseToViewpoint(pose)
              : { position: [5, 3, 7], target: [0, 1, 0] },
            transition: {
              type: flight ? ("smooth" as const) : ("cut" as const),
              duration: flight ?? 1,
            },
          };
        }),
      },
    };
  };
}

const room = cinematicScenes["cozy-room"];
const garden = cinematicScenes["golden-garden"];
const studio = cinematicScenes["character-studio"];

/** The living room without the people and the table. */
const emptyRoom = livingRoom().filter(
  ({ file }) =>
    !["person-parts.glb", "cat-parts.glb", "table.glb"].includes(file),
);

/** The height of the eyes of the starter person. */
const EYES = 1.32;
export const FACE: Vector = [0, EYES, 0.18];
export const CAT_FACE: Vector = [0, 0.42, 0.16];

export const filmScenes = {
  conversation: {
    ...room,
    objects: [
      ...emptyRoom,
      {
        file: "person-parts.glb",
        name: "Anna",
        position: [-0.62, 0, 0.45],
        turn: 82,
        clip: "Talk",
        colors: { Shirt: "#d2694f", Hair: "#9c5a2c", Trousers: "#3f4b63" },
      },
      {
        file: "person-parts.glb",
        name: "Ben",
        position: [0.62, 0, 0.45],
        turn: -82,
        clip: "Idle",
      },
    ],
    film: withFilm(
      [
        {
          name: "Establishing camera",
          position: [3.9, 2, 4.7],
          lookAt: [-0.1, 0.95, 0],
          lens: 28,
          move: { type: "crane", distance: 0.6, duration: 4 },
        },
        {
          name: "Two-shot camera",
          position: [0, 1.25, 3.5],
          lookAt: [0, 1.08, 0.45],
          lens: 35,
          move: { type: "dollyIn", distance: 0.35, duration: 3.5 },
        },
        {
          name: "Over Anna",
          position: [-1.42, 1.5, 1.02],
          lookAt: [0.62, 1.24, 0.42],
          lens: 40,
          sharp: ["Ben", FACE],
          fStop: 4,
        },
        {
          name: "Over Ben",
          position: [1.42, 1.5, 1.02],
          lookAt: [-0.62, 1.24, 0.42],
          lens: 40,
          sharp: ["Anna", FACE],
          fStop: 4,
        },
        {
          name: "Close on Anna",
          position: [0.75, 1.36, 1.5],
          lookAt: [-0.55, 1.24, 0.48],
          lens: 65,
          sharp: ["Anna", FACE],
          fStop: 2.8,
        },
        {
          name: "Close on Ben",
          position: [-0.75, 1.36, 1.5],
          lookAt: [0.55, 1.24, 0.48],
          lens: 65,
          sharp: ["Ben", FACE],
          fStop: 2.8,
        },
      ],
      [
        { name: "The room", camera: "Establishing camera", duration: 4 },
        { name: "Both", camera: "Two-shot camera", duration: 3.5 },
        { name: "Ben listens", camera: "Over Anna", duration: 2.5 },
        { name: "Anna talks", camera: "Over Ben", duration: 3 },
        { name: "Close on Anna", camera: "Close on Anna", duration: 2.5 },
        { name: "Close on Ben", camera: "Close on Ben", duration: 2 },
        { name: "Both again", camera: "Two-shot camera", duration: 3.5 },
      ],
    ),
  },
  "cat-film": {
    ...room,
    objects: [
      ...emptyRoom,
      {
        file: "cat-parts.glb",
        name: "Ginger",
        position: [-0.42, 0, 0.45],
        turn: 55,
        clip: "Idle",
      },
      {
        file: "cat-parts.glb",
        name: "Smoky",
        position: [0.42, 0, 0.5],
        turn: -55,
        clip: "Idle",
        colors: {
          Fur: "#7d8794",
          Stripes: "#59616d",
          "Light fur": "#e3e6ea",
          Irises: "#d9a531",
        },
      },
    ],
    film: withFilm(
      [
        {
          name: "Wide camera",
          position: [2.4, 1.25, 4.2],
          lookAt: [-0.1, 0.5, -0.1],
          lens: 28,
        },
        {
          name: "Close on Ginger",
          position: [0.95, 0.5, 2.1],
          lookAt: [-0.36, 0.38, 0.5],
          lens: 85,
          sharp: ["Ginger", CAT_FACE],
          fStop: 2.8,
        },
        {
          name: "Dolly camera",
          position: [0, 0.42, 3.4],
          lookAt: [0, 0.32, 0.45],
          lens: 40,
          move: { type: "dollyIn", distance: 1.3, duration: 4 },
        },
        {
          name: "Orbit camera",
          position: [-1.5, 0.85, 2.3],
          lookAt: [0.42, 0.3, 0.5],
          lens: 35,
          aimAt: ["Smoky", [0, 0.28, 0]],
          move: { type: "orbit", angle: Math.PI * 0.45, duration: 5 },
        },
      ],
      [
        { name: "At home", camera: "Wide camera", duration: 3 },
        { name: "Dolly in", camera: "Dolly camera", duration: 4 },
        { name: "Ginger", camera: "Close on Ginger", duration: 2.5 },
        { name: "Around Smoky", camera: "Orbit camera", duration: 5 },
      ],
    ),
  },
  "portrait-film": {
    ...studio,
    objects: [
      { file: "person-parts.glb", name: "Model", clip: "Idle" },
      // Something in the background makes the blur visible.
      { file: "lamp.glb", position: [-1.15, 0, -2.3] },
      { file: "bookshelf.glb", position: [1.05, 0, -2.9] },
      // On the table, the cat is as high as the face behind it.
      { file: "table.glb", position: [0.85, 0, 1] },
      {
        file: "cat-parts.glb",
        name: "Cat",
        position: [0.85, 0.75, 1.05],
        turn: 15,
        clip: "Idle",
      },
    ],
    change: withStudioFloor,
    film: withFilm(
      [
        {
          name: "Portrait camera",
          position: [0.55, 1.42, 2.7],
          lookAt: [0.02, 1.24, 0],
          lens: 85,
          sharp: ["Model", FACE],
          fStop: 1.8,
          move: { type: "dollyIn", distance: 0.25, duration: 4 },
        },
        {
          name: "Focus on the cat",
          position: [1.3, 1.32, 2.9],
          lookAt: [0.53, 1.25, 0.52],
          lens: 60,
          sharp: ["Cat", CAT_FACE],
          fStop: 1.4,
        },
        {
          name: "Focus on the model",
          position: [1.3, 1.32, 2.9],
          lookAt: [0.53, 1.25, 0.52],
          lens: 60,
          sharp: ["Model", FACE],
          fStop: 1.4,
        },
      ],
      [
        { name: "Portrait", camera: "Portrait camera", duration: 4 },
        { name: "Foreground", camera: "Focus on the cat", duration: 2 },
        {
          name: "Focus moves back",
          camera: "Focus on the model",
          duration: 3.5,
          flight: 1.6,
        },
      ],
    ),
  },
  "garden-film": {
    ...garden,
    film: withFilm(
      [
        {
          name: "Establishing camera",
          position: [5.2, 1.7, 7.6],
          lookAt: [-0.2, 1.1, -0.4],
          lens: 28,
          move: { type: "crane", distance: 1.2, duration: 5 },
        },
        {
          name: "Orbit camera",
          position: [2.4, 1.35, 3],
          lookAt: [0.35, 0.85, 0.3],
          lens: 35,
          aimAt: ["Person", [0, 0.85, 0]],
          move: { type: "orbit", angle: -Math.PI * 0.4, duration: 6 },
        },
        {
          name: "Tracking camera",
          position: [-2.6, 0.55, 3.4],
          lookAt: [-0.8, 0.3, 0.8],
          lens: 50,
          aimAt: ["Cat", [0, 0.28, 0]],
          sharp: ["Cat", CAT_FACE],
          fStop: 2.8,
          move: { type: "tracking", distance: 2, duration: 4, easing: "linear" },
        },
      ],
      [
        { name: "The garden", camera: "Establishing camera", duration: 5 },
        { name: "Around the friend", camera: "Orbit camera", duration: 6 },
        { name: "Past the cat", camera: "Tracking camera", duration: 4 },
      ],
    ),
  },
} satisfies Record<string, SceneRecipe>;
