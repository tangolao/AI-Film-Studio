import type { Easing } from "../cinema/types";
import { pathRotation, poseFrom } from "../sequence/evaluate";
import { toFrame } from "../sequence/time";
import type {
  Clip,
  LightChange,
  Marker,
  MarkerCategory,
  MotionPose,
  SequenceData,
  Track,
  TrackKind,
} from "../sequence/types";
import {
  createAnimationClip,
  createEnvironmentClip,
  createLightClip,
  createMarker,
  createMotionClip,
  createTrack,
  createVisibilityClip,
  emptySequence,
  trackTitle,
} from "../sequence/values";
import { createId } from "../scene/id";
import type { SceneData, Vector } from "../scene/types";
import { Vector3 } from "three";
import {
  cinematicScenes,
  livingRoom,
  type SceneRecipe,
} from "./cinematicScenes";
import { CAT_FACE, FACE, idOf, withFilm } from "./filmScenes";

/*
 * Small films that use the timeline: characters with several animations, people
 * and cats that really change their place, and lights that change. Everything
 * is ordinary data, so all of it can be edited.
 */

const FPS = emptySequence.fps;
const at = (seconds: number) => toFrame(seconds, FPS);
const place = (from: number, to: number, name?: string) => ({
  start: at(from),
  length: at(to) - at(from),
  name,
});

/**
 * How fast the feet of the starter models move back during a step, in meters
 * each second. At this speed they slide least. A test measures the models.
 */
export const WALK_SPEED = { person: 0.95, cat: 0.2 };

type Plan = { name: string; kind: TrackKind; clips: Clip[] };

/** One animation after the other, as [clip, end in seconds]. */
function animations(
  scene: SceneData,
  owner: string,
  steps: [clip: string, end: number, speed?: number][],
  blend = 0.35,
): Plan {
  const { asset } = scene.objects[idOf(scene, owner)];
  if (!asset || asset.source !== "library") {
    throw new Error(`${owner} has no animations.`);
  }
  let start = 0;
  const clips = steps.map(([clip, end, speed = 1], index) => {
    const next = createAnimationClip(
      place(start, end),
      { assetId: asset.id, clip },
      { speed, blendIn: index === 0 ? 0 : at(blend) },
    );
    start = end;
    return next;
  });
  return { name: owner, kind: "animation", clips };
}

/** Walks along a straight line and looks where it goes. */
function walk(
  owner: string,
  from: Vector,
  to: Vector,
  [start, end]: [number, number],
  { startTurn, endTurn }: { startTurn: number; endTurn?: number },
): Plan {
  const path = pathRotation(from, to);
  if (!path) throw new Error(`${owner} does not move.`);
  const direction = poseFrom({ position: new Vector3(), quaternion: path });
  const turned = (degrees: number): Vector => [0, (degrees * Math.PI) / 180, 0];
  const first: MotionPose = { position: from, rotation: turned(startTurn) };
  const last: MotionPose = {
    position: to,
    rotation: endTurn === undefined ? direction.rotation : turned(endTurn),
  };
  return {
    name: owner,
    kind: "motion",
    clips: [
      createMotionClip(place(start, end, "Walk across"), first, last, {
        easing: "linear",
        facing: "path",
        turnIn: at(0.4),
        turnOut: endTurn === undefined ? 0 : at(0.5),
      }),
    ],
  };
}

/** The speed of a walk clip that fits to a distance and a time. */
function walkSpeed(
  kind: keyof typeof WALK_SPEED,
  from: Vector,
  to: Vector,
  seconds: number,
) {
  const distance = new Vector3(...from).distanceTo(new Vector3(...to));
  return (
    Math.round((distance / seconds / WALK_SPEED[kind]) * 100) / 100
  );
}

function light(
  owner: string,
  change: LightChange,
  from: number,
  to: number,
  name?: string,
): Plan {
  return {
    name: owner,
    kind: "light",
    clips: [createLightClip(place(from, to, name), change)],
  };
}

function marker(
  seconds: number,
  category: MarkerCategory,
  name: string,
  notes = "",
) {
  return createMarker(at(seconds), category, name, notes);
}

/** Puts plans of the same object and kind on one track. */
function withSequence(
  scene: SceneData,
  plans: Plan[],
  markers: Marker[],
): SceneData {
  const tracks: Track[] = [];
  const groups: SequenceData["groups"] = [];
  for (const { name, kind, clips } of plans) {
    const objectId = kind === "environment" ? null : idOf(scene, name);
    const old = tracks.find(
      (track) => track.kind === kind && track.objectId === objectId,
    );
    if (old) {
      old.clips.push(...clips);
      continue;
    }
    const title = trackTitle(kind, objectId ? name : "");
    tracks.push(createTrack(kind, title, objectId, clips));
  }
  // Every object with several tracks gets a group.
  for (const name of new Set(plans.map((plan) => plan.name))) {
    const id = Object.values(scene.objects).find((item) => item.name === name)?.id;
    const own = tracks.filter(({ objectId }) => id && objectId === id);
    if (own.length < 2) continue;
    const group = { id: createId(), name };
    groups.push(group);
    for (const track of own) track.groupId = group.id;
  }
  return { ...scene, sequence: { ...emptySequence, tracks, groups, markers } };
}

const recipe = (value: SceneRecipe) => value;
const room = cinematicScenes["cozy-room"];
const night = cinematicScenes["night-room"];
const golden = cinematicScenes["golden-garden"];

const furniture = livingRoom().filter(
  ({ file }) =>
    !["person-parts.glb", "cat-parts.glb", "table.glb"].includes(file),
);

/* A walk through the room, and one through the garden */

const GINGER: [Vector, Vector] = [
  [-1.7, 0, 1],
  [0.86, 0, 0.9],
];
const SMOKY: [Vector, Vector] = [
  [0.75, 0, -0.75],
  [-0.95, 0, -0.1],
];
const GINGER_TIME: [number, number] = [4, 10];
const SMOKY_TIME: [number, number] = [11.5, 16];

const HIKER: [Vector, Vector] = [
  [0.7, 0, 4.4],
  [-0.4, 0, -0.9],
];
const HIKER_TIME: [number, number] = [2, 7];

export const sequenceFilms = {
  "talk-sequence": recipe({
    ...room,
    objects: [
      ...furniture,
      {
        file: "person-parts.glb",
        name: "Mia",
        position: [-0.62, 0, 0.45],
        turn: 82,
        clip: "Idle",
        colors: { Shirt: "#3f8f86", Hair: "#2f2420", Trousers: "#574a63" },
      },
      {
        file: "person-parts.glb",
        name: "Leo",
        position: [0.62, 0, 0.45],
        turn: -82,
        clip: "Idle",
        colors: { Shirt: "#d99a3d" },
      },
    ],
    film: (start) => {
      const scene = withFilm(
        [
          {
            name: "Room camera",
            position: [3.9, 2, 4.7],
            lookAt: [-0.1, 0.95, 0],
            lens: 28,
            move: { type: "dollyIn", distance: 0.7, duration: 5 },
          },
          {
            name: "Two-shot camera",
            position: [0, 1.25, 3.4],
            lookAt: [0, 1.06, 0.45],
            lens: 35,
            move: { type: "dollyIn", distance: 0.3, duration: 5 },
          },
          {
            name: "Close on Mia",
            position: [0.75, 1.36, 1.5],
            lookAt: [-0.55, 1.24, 0.48],
            lens: 65,
            sharp: ["Mia", FACE],
            fStop: 2.8,
          },
          {
            name: "Close on Leo",
            position: [-0.75, 1.36, 1.5],
            lookAt: [0.55, 1.24, 0.48],
            lens: 65,
            sharp: ["Leo", FACE],
            fStop: 2.8,
          },
          {
            name: "Over Leo",
            position: [1.42, 1.5, 1.02],
            lookAt: [-0.62, 1.24, 0.42],
            lens: 40,
            sharp: ["Mia", FACE],
            fStop: 4,
          },
        ],
        [
          { name: "The room", camera: "Room camera", duration: 5 },
          { name: "Both", camera: "Two-shot camera", duration: 5 },
          { name: "Mia asks", camera: "Close on Mia", duration: 4 },
          { name: "Leo answers", camera: "Close on Leo", duration: 4 },
          { name: "Mia agrees", camera: "Over Leo", duration: 4 },
          { name: "Leo laughs", camera: "Close on Leo", duration: 3 },
          { name: "Both again", camera: "Two-shot camera", duration: 5 },
        ],
      )(start);
      return withSequence(
        scene,
        [
          animations(scene, "Mia", [
            ["Idle", 2],
            ["Talk", 6],
            ["Idle", 10],
            ["Talk", 14],
            ["Idle", 18.5],
            ["Talk", 22],
            ["Idle", 27],
            ["Wave", 29.4],
            ["Idle", 30],
          ]),
          animations(scene, "Leo", [
            ["Idle", 6],
            ["Talk", 10],
            ["Idle", 14],
            ["Talk", 18],
            ["Idle", 22],
            ["Talk", 26],
            ["Idle", 30],
          ]),
        ],
        [
          marker(0, "sceneStart", "At home"),
          marker(2, "dialogue", "Mia 1", "Mia: Did you see the cats today?"),
          marker(6, "dialogue", "Leo 1", "Leo: They are asleep in the garden."),
          marker(10, "dialogue", "Mia 2", "Mia: Both of them? Again?"),
          marker(14, "dialogue", "Leo 2", "Leo: It is a warm day."),
          marker(18.5, "dialogue", "Mia 3", "Mia: Then I will join them."),
          marker(22, "dialogue", "Leo 3", "Leo: Wait for me!"),
          marker(27, "action", "Mia waves"),
          marker(30, "sceneEnd", "End"),
        ],
      );
    },
  }),
  "cats-sequence": recipe({
    ...room,
    objects: [
      ...furniture,
      {
        file: "cat-parts.glb",
        name: "Ginger",
        position: GINGER[0],
        turn: 35,
        clip: "Idle",
      },
      {
        file: "cat-parts.glb",
        name: "Smoky",
        position: SMOKY[0],
        turn: 10,
        clip: "Idle",
        colors: {
          Fur: "#7d8794",
          Stripes: "#59616d",
          "Light fur": "#e3e6ea",
          Irises: "#d9a531",
        },
      },
    ],
    film: (start) => {
      const scene = withFilm(
        [
          {
            name: "Room camera",
            position: [2.6, 1.5, 4.5],
            lookAt: [-0.3, 0.35, 0.1],
            lens: 28,
          },
          {
            name: "Follows Ginger",
            position: [-0.4, 0.55, 3.5],
            lookAt: [-1.7, 0.25, 1],
            lens: 45,
            aimAt: ["Ginger", [0, 0.24, 0.05]],
            sharp: ["Ginger", CAT_FACE],
            fStop: 4,
          },
          {
            name: "Close on Smoky",
            position: [0.35, 0.42, 1.15],
            lookAt: [0.75, 0.34, -0.7],
            lens: 60,
            aimAt: ["Smoky", [0, 0.32, 0.05]],
            sharp: ["Smoky", CAT_FACE],
            fStop: 2.8,
          },
          {
            name: "Follows Smoky",
            position: [-1.5, 0.75, 2.4],
            lookAt: [0.75, 0.25, -0.75],
            lens: 45,
            aimAt: ["Smoky", [0, 0.24, 0.05]],
            sharp: ["Smoky", CAT_FACE],
            fStop: 4,
          },
        ],
        [
          { name: "The room", camera: "Room camera", duration: 4 },
          { name: "Ginger walks", camera: "Follows Ginger", duration: 5 },
          { name: "Smoky watches", camera: "Close on Smoky", duration: 2.5 },
          { name: "Smoky walks", camera: "Follows Smoky", duration: 4.5 },
          { name: "Together", camera: "Room camera", duration: 4 },
        ],
      )(start);
      const seconds = ([from, to]: [number, number]) => to - from;
      return withSequence(
        scene,
        [
          animations(scene, "Ginger", [
            ["Idle", GINGER_TIME[0]],
            [
              "Walk",
              GINGER_TIME[1],
              walkSpeed("cat", ...GINGER, seconds(GINGER_TIME)),
            ],
            ["Idle", 16.5],
            ["Talk", 18.5],
            ["Idle", 20],
          ]),
          walk("Ginger", ...GINGER, GINGER_TIME, { startTurn: 35, endTurn: -120 }),
          animations(scene, "Smoky", [
            ["Idle", SMOKY_TIME[0]],
            [
              "Walk",
              SMOKY_TIME[1],
              walkSpeed("cat", ...SMOKY, seconds(SMOKY_TIME)),
            ],
            ["Idle", 20],
          ]),
          walk("Smoky", ...SMOKY, SMOKY_TIME, { startTurn: 10, endTurn: 70 }),
        ],
        [
          marker(0, "sceneStart", "A quiet afternoon"),
          marker(GINGER_TIME[0], "action", "Ginger gets up"),
          marker(SMOKY_TIME[0], "action", "Smoky follows"),
          marker(16.5, "sound", "Meow"),
          marker(20, "sceneEnd", "End"),
        ],
      );
    },
  }),
  "walk-sequence": recipe({
    ...golden,
    objects: [
      { file: "garden.glb" },
      { file: "tree.glb", position: [-2.9, 0, -1.8] },
      { file: "tree.glb", name: "Small tree", position: [3, 0, -2.2], scale: 0.8 },
      { file: "pine.glb", position: [-4.2, 0, -3.4] },
      {
        file: "person-parts.glb",
        name: "Hiker",
        position: HIKER[0],
        turn: 140,
        clip: "Idle",
        colors: { Shirt: "#b8533a" },
      },
    ],
    film: (start) => {
      const scene = withFilm(
        [
          {
            name: "Garden camera",
            position: [4.6, 1.9, 7.6],
            lookAt: [0.2, 0.9, 1.6],
            lens: 28,
          },
          {
            name: "Walking camera",
            position: [3.5, 1.2, 3.2],
            lookAt: [0.7, 0.95, 4.2],
            lens: 40,
            aimAt: ["Hiker", [0, 0.92, 0]],
            sharp: ["Hiker", FACE],
            fStop: 4,
          },
          {
            name: "Arrival camera",
            position: [1.3, 1.3, 1.6],
            lookAt: [-0.4, 1.1, -0.9],
            lens: 45,
            aimAt: ["Hiker", [0, 1.05, 0]],
            sharp: ["Hiker", FACE],
            fStop: 2.8,
            move: { type: "orbit", angle: 0.5, duration: 6 },
          },
        ],
        [
          { name: "The garden", camera: "Garden camera", duration: 3.5 },
          { name: "On the way", camera: "Walking camera", duration: 4 },
          { name: "Arrived", camera: "Arrival camera", duration: 7.5 },
        ],
      )(start);
      const speed = walkSpeed("person", ...HIKER, HIKER_TIME[1] - HIKER_TIME[0]);
      const camera = scene.objects[idOf(scene, "Walking camera")];
      const [x, y, z] = camera.transform.position;
      const { rotation } = camera.transform;
      return withSequence(
        scene,
        [
          animations(scene, "Hiker", [
            ["Idle", HIKER_TIME[0]],
            ["Walk", HIKER_TIME[1], speed],
            ["Idle", 10.5],
            ["Wave", 12.9],
            ["Idle", 15],
          ]),
          walk("Hiker", ...HIKER, HIKER_TIME, { startTurn: 140, endTurn: 35 }),
          {
            // The camera goes along with the walk.
            name: "Walking camera",
            kind: "motion",
            clips: [
              createMotionClip(
                place(3, 7.5, "Goes along"),
                { position: [x, y, z], rotation },
                { position: [x - 0.9, y, z - 3.2], rotation },
                { easing: "inOut", facing: "fixed" },
              ),
            ],
          },
        ],
        [
          marker(0, "sceneStart", "Golden hour"),
          marker(HIKER_TIME[0], "action", "Starts to walk"),
          marker(3.5, "cameraCut", "Side view"),
          marker(HIKER_TIME[1], "action", "Arrives"),
          marker(15, "sceneEnd", "End"),
        ],
      );
    },
  }),
  "light-sequence": recipe({
    ...night,
    film: (start) => {
      const scene = withFilm(
        [
          {
            name: "Room camera",
            position: [3.7, 1.9, 4.6],
            lookAt: [-0.2, 0.9, -0.3],
            lens: 28,
            move: { type: "dollyIn", distance: 0.5, duration: 5 },
          },
          {
            name: "Person camera",
            position: [1.1, 1.35, 2.5],
            lookAt: [-0.12, 1.12, 0.35],
            lens: 50,
            sharp: ["Person", FACE],
            fStop: 2.8,
          },
          {
            name: "Cat camera",
            position: [-0.35, 0.55, 2.4],
            lookAt: [-1.35, 0.3, 0.55],
            lens: 50,
            sharp: ["Cat", CAT_FACE],
            fStop: 2.8,
          },
        ],
        [
          { name: "In the dark", camera: "Room camera", duration: 6.5 },
          { name: "In the light", camera: "Person camera", duration: 3.5 },
          { name: "The cat", camera: "Cat camera", duration: 2 },
          { name: "Good night", camera: "Room camera", duration: 3 },
        ],
      )(start);
      const lamp = scene.objects[idOf(scene, "Lamp light")].light;
      const front = scene.objects[idOf(scene, "Soft front light")].light;
      if (!lamp || !front) throw new Error("The lights of the room are missing.");
      const change = (from: number, to: number, easing: Easing = "inOut") => ({
        property: "intensity" as const,
        from,
        to,
        easing,
      });
      const { exposure } = scene.render;
      return withSequence(
        scene,
        [
          light("Lamp light", { property: "enabled", value: false }, 0, 5, "Off"),
          light("Lamp light", change(lamp.intensity * 0.25, lamp.intensity * 1.3), 5, 6.5, "Gets brighter"),
          light("Lamp light", { property: "enabled", value: false }, 13.5, 15, "Off again"),
          light("Soft front light", change(front.intensity * 0.45, front.intensity), 5, 7, "Fills the room"),
          light("Soft front light", change(front.intensity, front.intensity * 0.25), 10, 13, "Fades"),
          {
            name: "Cat",
            kind: "visibility",
            clips: [createVisibilityClip(place(0, 5, "Not here yet"), false)],
          },
          {
            name: "World",
            kind: "environment",
            clips: [
              createEnvironmentClip(place(10, 13.5, "Darker"), "exposure", exposure, exposure * 0.6),
            ],
          },
        ],
        [
          marker(0, "sceneStart", "Moonlight"),
          marker(5, "lighting", "Lamp on", "The cat appears together with the light."),
          marker(10, "lighting", "Gets darker"),
          marker(13.5, "lighting", "Lamp off"),
          marker(15, "sceneEnd", "End"),
        ],
      );
    },
  }),
} satisfies Record<string, SceneRecipe>;
