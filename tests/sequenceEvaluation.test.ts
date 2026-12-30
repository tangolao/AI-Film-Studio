import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, beforeEach, test } from "node:test";
import {
  AnimationMixer,
  Group,
  LoopRepeat,
  Matrix4,
  Quaternion,
  Vector3,
  type AnimationClip as ThreeClip,
  type Object3D,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { startLibrary } from "../src/assets/library";
import {
  assetIdsInProject,
  replaceAssetIds,
} from "../src/assets/references";
import { hasFile, type ModelAsset } from "../src/assets/types";
import { filmPose } from "../src/cinema/evaluate";
import { undo } from "../src/history/history";
import { createLightSettings } from "../src/lighting/values";
import { readLiveProject, showProject } from "../src/project/liveProject";
import { readPackage, writePackage } from "../src/project/package";
import {
  buildReadyScene,
  modelsOf,
  readyScenes,
  type ReadySceneId,
} from "../src/project/readyScenes";
import { parseProject } from "../src/project/schema";
import { WALK_SPEED } from "../src/project/sequenceFilms";
import { createProject } from "../src/project/templates";
import type { Project } from "../src/project/types";
import { reparent } from "../src/scene/actions";
import {
  createCamera,
  createEmptyScene,
  createGroup,
  createLight,
  createModelObject,
  createPrimitive,
} from "../src/scene/factory";
import { worldMatrix } from "../src/scene/matrices";
import { insertObject, patchObject } from "../src/scene/operations";
import { registerNode } from "../src/scene/runtime";
import type { SceneData } from "../src/scene/types";
import { addAnimation, canAnimate } from "../src/sequence/actions";
import {
  activeTracks,
  animationLayers,
  lightAt,
  motionAt,
  objectMotion,
  poseOfObject,
  sceneAt,
  sourceTime,
  switchesLight,
  visibleAt,
} from "../src/sequence/evaluate";
import { insertTracks } from "../src/sequence/operations";
import { PosePlayer } from "../src/sequence/player";
import {
  clipProblem,
  motionHints,
  motionSpeed,
  sequenceHints,
} from "../src/sequence/problems";
import { applyFrame } from "../src/sequence/runtime";
import { filmDuration, filmFrames } from "../src/sequence/time";
import type { AnimationClip, Clip, MotionClip, Track } from "../src/sequence/types";
import {
  createAnimationClip,
  createEnvironmentClip,
  createEventClip,
  createLightClip,
  createMarker,
  createMotionClip,
  createTrack,
  createVisibilityClip,
} from "../src/sequence/values";
import { useScene } from "../src/store/useSceneStore";
import { usePlayback } from "../src/store/usePlaybackStore";
import {
  importModel,
  MemoryAssetStorage,
  resetScene,
  toVersion4,
} from "./support/helpers";

type Loaded = { scene: Group; clips: ThreeClip[] };

async function load(name: string): Promise<Loaded> {
  const file = readFileSync(
    new URL(`../public/models/starter/${name}`, import.meta.url),
  );
  const data = file.buffer.slice(
    file.byteOffset,
    file.byteOffset + file.byteLength,
  ) as ArrayBuffer;
  const { scene, animations } = await new GLTFLoader().parseAsync(data, "");
  return { scene, clips: animations };
}

const storage = new MemoryAssetStorage();
let person: Loaded;
let personAsset: ModelAsset;
let catAsset: ModelAsset;

before(async () => {
  await startLibrary(storage);
  person = await load("person-parts.glb");
  personAsset = await importModel("person-parts.glb");
  catAsset = await importModel("cat-parts.glb");
});

beforeEach(() => {
  usePlayback.getState().update({ time: 0, playing: false });
});

const close = (a: number, b: number, message?: string) =>
  assert.ok(Math.abs(a - b) < 1e-5, `${message ?? ""} ${a} is not ${b}`);

const pose = (x: number, z = 0, turn = 0) => ({
  position: [x, 0, z] as [number, number, number],
  rotation: [0, turn, 0] as [number, number, number],
});
const withTracks = (scene: SceneData, ...tracks: Track[]): SceneData => ({
  ...scene,
  sequence: insertTracks(scene.sequence, tracks),
});

/** Two people. Neither of them has an animation of its own. */
function twoPeople() {
  const anna = { ...createModelObject(personAsset), name: "Anna", animation: null };
  const ben = { ...createModelObject(personAsset), name: "Ben", animation: null };
  const scene = insertObject(insertObject(createEmptyScene(), anna), ben);
  return { scene, anna: anna.id, ben: ben.id };
}

const personClip = (
  clip: string,
  start: number,
  end: number,
  values: Partial<AnimationClip> = {},
) =>
  createAnimationClip(
    { start, length: end - start },
    { assetId: personAsset.id, clip },
    values,
  );

/* Animation */

test("a character plays one animation after the other", () => {
  const { scene, anna, ben } = twoPeople();
  const film = withTracks(
    scene,
    createTrack("animation", "A", anna, [
      personClip("Idle", 0, 90),
      personClip("Walk", 90, 240),
      personClip("Talk", 240, 360),
      personClip("Idle", 360, 450),
    ]),
    createTrack("animation", "B", ben, [personClip("Talk", 0, 100)]),
  );
  const names = (id: string, seconds: number) =>
    animationLayers(film, id, seconds).map(({ clip }) => clip);
  assert.deepEqual(names(anna, 1), ["Idle"]);
  assert.deepEqual(names(anna, 3), ["Walk"]);
  assert.deepEqual(names(anna, 7.99), ["Walk"]);
  assert.deepEqual(names(anna, 8), ["Talk"]);
  assert.deepEqual(names(anna, 12), ["Idle"]);
  assert.deepEqual(names(ben, 3), ["Talk"], "the other one is independent");
  // Without anything after it, the last pose stays.
  const [held] = animationLayers(film, ben, 9);
  assert.equal(held.clip, "Talk");
  assert.equal(held.elapsed, animationLayers(film, ben, 20)[0].elapsed);
});

test("without tracks, an object plays its own clip as before", () => {
  const { scene, anna } = twoPeople();
  const film = patchObject(scene, anna, {
    animation: { clip: "Wave", speed: 1.5, loop: true },
  });
  const [layer, ...others] = animationLayers(film, anna, 2);
  assert.equal(others.length, 0);
  assert.equal(layer.clip, "Wave");
  assert.equal(layer.elapsed, 3);
  // Between clips of the timeline, its own clip goes on.
  const mixed = withTracks(
    film,
    createTrack("animation", "A", anna, [personClip("Walk", 30, 60)]),
  );
  assert.equal(animationLayers(mixed, anna, 1.5)[0].clip, "Walk");
  assert.deepEqual(animationLayers(mixed, anna, 2.5), animationLayers(film, anna, 2.5));
});

test("speed, offset, repeat, and direction choose the time in the source", () => {
  const { scene, anna } = twoPeople();
  const time = (values: Partial<AnimationClip>, seconds: number, length = 2) => {
    const film = withTracks(
      scene,
      createTrack("animation", "A", anna, [personClip("Walk", 0, 600, values)]),
    );
    return sourceTime(animationLayers(film, anna, seconds)[0], length);
  };
  close(time({ loop: true }, 1), 1);
  close(time({ loop: true }, 2.5), 0.5);
  close(time({ loop: false }, 2.5), 2);
  close(time({ speed: 2 }, 0.5), 1);
  close(time({ offset: 0.5 }, 1), 1.5);
  close(time({ reverse: true }, 0.5), 1.5);
  // Before the start of the source, the first pose waits.
  close(time({ loop: false, offset: -1 }, 0.5), 0);
});

test("clips blend with weights that only depend on the time", () => {
  const { scene, anna } = twoPeople();
  const film = withTracks(
    scene,
    createTrack("animation", "A", anna, [
      personClip("Idle", 0, 90),
      personClip("Walk", 90, 200, { blendIn: 30 }),
    ]),
  );
  const weight = (name: string, frame: number) =>
    animationLayers(film, anna, frame / 30).find(({ clip }) => clip === name)
      ?.weight ?? 0;
  close(weight("Idle", 89), 1);
  close(weight("Idle", 105), 0.5);
  close(weight("Walk", 105), 0.5);
  close(weight("Walk", 120), 1);
  for (let frame = 0; frame < 250; frame += 3) {
    const layers = animationLayers(film, anna, frame / 30);
    close(layers.reduce((sum, item) => sum + item.weight, 0), 1, `${frame}`);
  }

  // Clips that overlap cross over for the whole overlap.
  const crossed = withTracks(
    scene,
    createTrack("animation", "A", anna, [
      personClip("Idle", 0, 100),
      personClip("Walk", 80, 200),
    ]),
  );
  const [first] = animationLayers(crossed, anna, 90 / 30);
  close(first.weight, 0.5);
});

/** Every bone of a model as numbers. */
function readPose(root: Object3D) {
  const values: number[] = [];
  root.traverse(({ position, quaternion, scale }) => {
    values.push(...position.toArray(), ...quaternion.toArray(), ...scale.toArray());
  });
  return values;
}

function assertSamePose(a: number[], b: number[], message: string) {
  assert.equal(a.length, b.length);
  const worst = Math.max(...a.map((value, index) => Math.abs(value - b[index])));
  assert.ok(worst < 1e-6, `${message}: a bone is ${worst} away`);
}

test("a frame has one pose, from every direction and after every path", () => {
  const { scene, anna } = twoPeople();
  const film = withTracks(
    scene,
    createTrack("animation", "A", anna, [
      personClip("Idle", 0, 60),
      personClip("Walk", 60, 200, { blendIn: 20, speed: 1.3 }),
      personClip("Walk", 180, 300, { offset: 0.4 }),
      personClip("Talk", 300, 420, { blendIn: 15, reverse: true }),
    ]),
  );
  const find = ({ clip }: { clip: string }) =>
    person.clips.find(({ name }) => name === clip) ?? null;
  const showAll = (frames: number[]) => {
    const root = cloneSkinned(person.scene);
    const player = new PosePlayer(root);
    const poses = new Map<number, number[]>();
    for (const frame of frames) {
      player.apply(animationLayers(film, anna, frame / 30), find);
      poses.set(frame, readPose(root));
    }
    return poses;
  };
  const frames = Array.from({ length: 150 }, (_, index) => index * 3);
  const forward = showAll(frames);
  const backward = showAll([...frames].reverse());
  const mixed = showAll([...frames].sort((a, b) => (a * 7919) % 451 - ((b * 7919) % 451)));
  for (const frame of frames) {
    const alone = showAll([frame]).get(frame) ?? [];
    assertSamePose(forward.get(frame) ?? [], alone, `forward ${frame}`);
    assertSamePose(backward.get(frame) ?? [], alone, `backward ${frame}`);
    assertSamePose(mixed.get(frame) ?? [], alone, `mixed ${frame}`);
  }
});

test("one animation looks the same as with a plain Three.js mixer", () => {
  const { scene, anna } = twoPeople();
  const film = patchObject(scene, anna, {
    animation: { clip: "Walk", speed: 1, loop: true },
  });
  const [a, b] = [cloneSkinned(person.scene), cloneSkinned(person.scene)];
  const walk = person.clips.find(({ name }) => name === "Walk");
  assert.ok(walk);
  const mixer = new AnimationMixer(a);
  mixer.clipAction(walk).setLoop(LoopRepeat, Infinity).play();
  const player = new PosePlayer(b);
  for (const time of [0, 0.3, 0.9, 1.7, 0.2]) {
    mixer.setTime(time);
    player.apply(animationLayers(film, anna, time), () => walk);
    assertSamePose(readPose(a), readPose(b), `${time}`);
  }
});

test("animations only fit models with the same bones", () => {
  const { scene, anna } = twoPeople();
  resetScene(scene);
  assert.ok(canAnimate(anna, personAsset.id));
  assert.ok(!canAnimate(anna, catAsset.id));
  assert.equal(addAnimation(anna, { assetId: catAsset.id, clip: "Walk" }), null);
  const id = addAnimation(anna, { assetId: personAsset.id, clip: "Walk" });
  assert.ok(id);
  // The next one goes after it, so clicks make a sequence.
  addAnimation(anna, { assetId: personAsset.id, clip: "Talk" });
  assert.deepEqual(
    useScene.getState().sequence.tracks[0].clips.map(({ start }) => start),
    [0, 33],
  );
  const [track] = useScene.getState().sequence.tracks;
  const find = (assetId: string) =>
    [personAsset, catAsset].find((asset) => asset.id === assetId);
  const problem = (clip: Clip) => clipProblem(useScene.getState(), track, clip, find);
  assert.equal(problem(track.clips[0]), null);
  assert.match(problem(personClip("Fly", 0, 10)) ?? "", /no animation called Fly/);
  assert.match(
    problem(createAnimationClip({ start: 0, length: 9 }, { assetId: "gone", clip: "Walk" })) ?? "",
    /missing/,
  );
  // The source never changes. The clip is only an instance of it.
  assert.equal(personAsset.model.clips.length, 4);
});

/* Motion */

test("a person walks from the door to the sofa and looks along the path", () => {
  const { scene, anna } = twoPeople();
  const walk = createMotionClip({ start: 60, length: 150 }, pose(-2, 0), pose(3, 0), {
    easing: "linear",
  });
  const film = withTracks(
    patchObject(scene, anna, {
      transform: { ...scene.objects[anna].transform, position: [9, 0, 9] },
    }),
    createTrack("motion", "M", anna, [walk]),
    createTrack("animation", "A", anna, [
      personClip("Walk", 60, 210),
      personClip("Idle", 210, 300),
    ]),
  );
  const place = (seconds: number) =>
    new Vector3().setFromMatrixPosition(worldMatrix(film, anna, seconds));
  assert.deepEqual(place(1).toArray(), [9, 0, 9], "its own place comes first");
  close(place(2).x, -2);
  close(place(4.5).x, 0.5);
  close(place(7).x, 3);
  close(place(20).x, 3, "it stays where the walk ends");
  const front = new Vector3(0, 0, 1).transformDirection(worldMatrix(film, anna, 4));
  close(front.x, 1);
  // The object itself did not change.
  assert.deepEqual(film.objects[anna].transform.position, [9, 0, 9]);
  assert.equal(animationLayers(film, anna, 5)[0].clip, "Walk");
  assert.equal(animationLayers(film, anna, 8)[0].clip, "Idle");
});

test("easing and turns are exact at both ends", () => {
  const clip = (values: Partial<MotionClip>) =>
    createMotionClip({ start: 0, length: 100 }, pose(0, 0, 1), pose(0, 10, 2), values);
  const x = (values: Partial<MotionClip>, frame: number) =>
    motionAt(clip(values), frame).position.z;
  for (const easing of ["linear", "in", "out", "inOut"] as const) {
    close(x({ easing }, 0), 0);
    close(x({ easing }, 100), 10);
  }
  close(x({ easing: "linear" }, 25), 2.5);
  assert.ok(x({ easing: "in" }, 25) < 2.5);
  assert.ok(x({ easing: "out" }, 25) > 2.5);
  close(x({ easing: "inOut" }, 50), 5);

  const angle = (values: Partial<MotionClip>, frame: number, turn: number) =>
    motionAt(clip(values), frame).quaternion.angleTo(
      new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn),
    );
  const near = (value: number) => assert.ok(value < 1e-3, `${value}`);
  near(angle({ facing: "fixed" }, 70, 1));
  near(angle({ facing: "turn", easing: "linear" }, 50, 1.5));
  near(angle({ facing: "path" }, 50, 0));
  near(angle({ facing: "path", turnIn: 20 }, 0, 1));
  near(angle({ facing: "path", turnIn: 20, turnOut: 20 }, 50, 0));
  near(angle({ facing: "path", turnOut: 20 }, 100, 2));
});

test("a movement is in the space of the parent", () => {
  const group = {
    ...createGroup(),
    name: "Boat",
    transform: {
      position: [5, 1, 0] as [number, number, number],
      rotation: [0, Math.PI / 2, 0] as [number, number, number],
      scale: [2, 2, 2] as [number, number, number],
    },
  };
  const cube = createPrimitive("cube");
  const scene = insertObject(
    insertObject(createEmptyScene(), group),
    cube,
    group.id,
  );
  const film = withTracks(
    scene,
    createTrack("motion", "Cube", cube.id, [
      createMotionClip({ start: 0, length: 30 }, pose(0, 0), pose(0, 4), {
        easing: "linear",
      }),
    ]),
    createTrack("motion", "Boat", group.id, [
      createMotionClip(
        { start: 0, length: 30 },
        { position: [5, 1, 0], rotation: [0, Math.PI / 2, 0] },
        { position: [5, 11, 0], rotation: [0, Math.PI / 2, 0] },
        { easing: "linear", facing: "fixed" },
      ),
    ]),
  );
  const place = new Vector3().setFromMatrixPosition(worldMatrix(film, cube.id, 0.5));
  // Half of 4 along Z, twice as large, and turned to the X axis of the world.
  close(place.x, 9);
  close(place.y, 6);
  close(place.z, 0);

  // Taking the cube out of the boat keeps both ends of its path in the world.
  resetScene(film);
  reparent([cube.id], null);
  const [track] = useScene.getState().sequence.tracks;
  const { from, to } = track.clips[0] as MotionClip;
  close(from.position[0], 5);
  close(to.position[0] - from.position[0], 8);
});

test("a camera follows a moving character, with its focus", () => {
  const { scene, anna } = twoPeople();
  const camera = createCamera();
  const object = {
    ...camera,
    transform: { ...camera.transform, position: [0, 1, 8] as [number, number, number] },
    camera: camera.camera && {
      ...camera.camera,
      target: { type: "object" as const, objectId: anna, offset: [0, 1, 0] as [number, number, number] },
      focus: { mode: "object" as const, objectId: anna, offset: [0, 1, 0] as [number, number, number] },
    },
  };
  const base = insertObject(scene, object);
  const film = withTracks(
    {
      ...base,
      film: {
        ...base.film,
        shots: [{ ...base.film.shots[0], cameraId: camera.id, duration: 10 }],
      },
    },
    createTrack("motion", "M", anna, [
      createMotionClip({ start: 0, length: 150 }, pose(-4), pose(4), {
        easing: "linear",
      }),
    ]),
  );
  for (const time of [0, 1, 2.5, 4, 5]) {
    const { position, quaternion, focus } = filmPose(film, time);
    const target = new Vector3(-4 + 1.6 * time, 1, 0);
    const look = new Vector3(0, 0, -1).applyQuaternion(quaternion);
    assert.ok(
      look.angleTo(target.clone().sub(position)) < 1e-3,
      `the camera looks at the person at ${time}`,
    );
    // The focus is the depth in the viewing direction.
    close(focus, target.distanceTo(position));
  }
});

/* Visibility, lights, and the world */

test("visibility only counts inside of its clip, and parents hide children", () => {
  const { scene, anna, ben } = twoPeople();
  const film = withTracks(
    scene,
    createTrack("visibility", "V", anna, [
      createVisibilityClip({ start: 0, length: 300 }, false),
    ]),
  );
  assert.equal(visibleAt(film, anna, 9.99), false);
  assert.equal(visibleAt(film, anna, 10), true);
  assert.equal(visibleAt(film, ben, 1), true);
  const hidden = patchObject(film, anna, { visible: false });
  assert.equal(visibleAt(hidden, anna, 12), false);
});

test("lights turn on, change, and keep their last value", () => {
  const lamp = createLight(createLightSettings("point"));
  const scene = insertObject(createEmptyScene(), lamp);
  assert.ok(lamp.light);
  const film = withTracks(
    scene,
    createTrack("light", "Switch", lamp.id, [
      createLightClip({ start: 0, length: 150 }, { property: "enabled", value: false }),
    ]),
    createTrack("light", "Value", lamp.id, [
      createLightClip(
        { start: 150, length: 30 },
        { property: "intensity", from: 2, to: 10, easing: "linear" },
      ),
      createLightClip(
        { start: 150, length: 30 },
        { property: "color", from: "#000000", to: "#ffffff", easing: "linear" },
      ),
    ]),
  );
  const light = (time: number) => {
    const value = lightAt(film, lamp.id, time);
    assert.ok(value);
    return value;
  };
  assert.equal(light(4.9).enabled, false);
  assert.equal(light(5).enabled, true);
  close(light(5.5).intensity, 6);
  close(light(60).intensity, 10);
  assert.equal(light(5).color, "#000000");
  assert.equal(light(8).color, "#ffffff");
  assert.ok(switchesLight(film, lamp.id));
  assert.equal(film.objects[lamp.id].light, lamp.light, "the scene is the same");
  // Equal values are the same object, so nothing is updated for no reason.
  assert.equal(light(60), light(70));
});

test("exposure and fog change with the time, and not in the project", () => {
  const scene = createEmptyScene();
  const film = withTracks(
    scene,
    createTrack("environment", "World", null, [
      createEnvironmentClip({ start: 450, length: 150 }, "exposure", 1, 0.2, "linear"),
      createEnvironmentClip({ start: 0, length: 30 }, "fogDensity", 0, 0.1, "linear"),
    ]),
  );
  assert.equal(sceneAt(film, 10).render, film.render);
  close(sceneAt(film, 17.5).render.exposure, 0.6);
  close(sceneAt(film, 20).render.exposure, 0.2);
  close(sceneAt(film, 0.5).environment.fog.density, 0.05);
  assert.equal(sceneAt(scene, 3), scene);
});

test("mute, solo, clips that are off, and upper tracks", () => {
  const cube = createPrimitive("cube");
  const scene = insertObject(createEmptyScene(), cube);
  const go = (x: number) =>
    createTrack("motion", `${x}`, cube.id, [
      createMotionClip({ start: 0, length: 30 }, pose(x), pose(x), { facing: "fixed" }),
    ]);
  const [a, b] = [go(1), go(2)];
  const x = (...tracks: Track[]) =>
    objectMotion(withTracks(scene, ...tracks), cube.id, 0.5)?.position.x ?? null;
  assert.equal(x(a, b), 1, "the upper track wins");
  assert.equal(x({ ...a, muted: true }, b), 2);
  assert.equal(x(a, { ...b, solo: true }), 2);
  assert.equal(x({ ...a, muted: true, solo: true }, b), null);
  assert.equal(x({ ...a, clips: a.clips.map((clip) => ({ ...clip, enabled: false })) }), null);
  assert.equal(activeTracks(withTracks(scene, a, b).sequence).length, 2);
  // On the same track, the clip that starts later wins.
  const later = createMotionClip({ start: 10, length: 20 }, pose(3), pose(3), {
    facing: "fixed",
  });
  assert.equal(x({ ...a, clips: [later, ...a.clips] }), 3);
});

/* Live objects */

test("the live scene follows the timeline and then goes back", () => {
  const cube = createPrimitive("cube");
  const scene = insertObject(createEmptyScene(), {
    ...cube,
    transform: { ...cube.transform, position: [7, 0, 0] },
  });
  const film = withTracks(
    scene,
    createTrack("motion", "M", cube.id, [
      createMotionClip({ start: 30, length: 30 }, pose(0), pose(3), { easing: "linear" }),
    ]),
    createTrack("visibility", "V", cube.id, [
      createVisibilityClip({ start: 90, length: 30 }, false),
    ]),
  );
  resetScene(film);
  const node = new Group();
  const release = registerNode(cube.id, node);
  const before = JSON.stringify(useScene.getState());
  const x = (time: number) => {
    applyFrame(time);
    return node.position.x;
  };
  close(x(0), 7);
  close(x(1.5), 1.5);
  close(x(9), 3);
  close(x(1.5), 1.5);
  applyFrame(3.5);
  assert.equal(node.visible, false);
  // The live object is where the evaluator says, also for cameras.
  const world = new Matrix4().compose(node.position, node.quaternion, node.scale);
  close(
    new Vector3().setFromMatrixPosition(world).x,
    new Vector3().setFromMatrixPosition(worldMatrix(film, cube.id, 3.5)).x,
  );
  assert.equal(JSON.stringify(useScene.getState()), before, "nothing is saved");

  useScene.setState({ sequence: { ...film.sequence, tracks: [] } });
  applyFrame(3.5);
  close(node.position.x, 7);
  assert.equal(node.visible, true);
  release();
});

/* Hints */

test("the studio warns about sliding feet and lost clips", () => {
  const { scene, anna } = twoPeople();
  const walk = createMotionClip({ start: 0, length: 60 }, pose(0), pose(4));
  const motion = createTrack("motion", "M", anna, [walk]);
  const alone = withTracks(scene, motion);
  assert.match(motionHints(alone, motion, walk)[0], /glides/);
  const both = withTracks(
    alone,
    createTrack("animation", "A", anna, [personClip("Walk", 0, 60)]),
  );
  const hints = motionHints(both, motion, walk);
  assert.match(hints[0], /2\.00 m\/s/);
  assert.match(hints[1], /Linear/);
  const long = withTracks(
    scene,
    createTrack("event", "E", null, [createEventClip({ start: 0, length: 9000 }, "sound")]),
  );
  assert.match(sequenceHints(long)[0], /after the end of the film/);
});

/* Saving */

const makeModels = async (id: ReadySceneId) => {
  const models = new Map<string, ModelAsset>();
  for (const file of new Set(modelsOf(id))) {
    models.set(file, await importModel(file));
  }
  return models;
};

const sequenceIds = [
  "talk-sequence",
  "cats-sequence",
  "walk-sequence",
  "light-sequence",
] as const;

async function readyProject(id: ReadySceneId): Promise<Project> {
  const scene = buildReadyScene(id, await makeModels(id));
  showProject({ ...createProject("empty", id), scene });
  return readLiveProject();
}

test("version 5 projects open with an empty timeline and look the same", async () => {
  const project = await readyProject("conversation");
  const { sequence: _sequence, ...scene } = structuredClone(project.scene);
  const { loop: _loop, ...timeline } = project.timeline;
  const old = { ...structuredClone(project), schemaVersion: 5, scene, timeline };
  const result = parseProject(old);
  assert.ok(result.ok);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.project.scene, project.scene);
  assert.equal(result.project.scene.sequence.tracks.length, 0);
  // Its characters still play their own clips.
  for (const object of Object.values(result.project.scene.objects)) {
    if (!object.animation) continue;
    const [layer] = animationLayers(result.project.scene, object.id, 3);
    assert.equal(layer.clip, object.animation.clip);
    assert.equal(layer.elapsed, 3 * object.animation.speed);
  }
  const version4 = parseProject(toVersion4(createProject("river", "Old")));
  assert.ok(version4.ok);
  assert.equal(version4.project.scene.film.shots.length, 3);
});

test("a timeline is the same after saving and opening", async () => {
  for (const id of sequenceIds) {
    const project = await readyProject(id);
    const result = parseProject(JSON.parse(JSON.stringify(project)));
    assert.ok(result.ok, id);
    assert.deepEqual(result.warnings, [], id);
    assert.deepEqual(result.project.scene, project.scene, id);
  }
});

test("damaged parts are left out with a warning, and the rest stays", async () => {
  const project = structuredClone(await readyProject("cats-sequence"));
  const { tracks, markers } = project.scene.sequence;
  const count = tracks[0].clips.length;
  Object.assign(tracks[0].clips[0], { length: -4 });
  Object.assign(tracks[0].clips[1], { speed: "fast" });
  Object.assign(tracks[1], { objectId: "nobody" });
  Object.assign(markers[0], { frame: 1.5 });
  tracks.push({ ...tracks[2] });
  const result = parseProject(project);
  assert.ok(result.ok);
  // The copied track repeats its own ID and the ones of its three clips.
  const expected = [
    /tracks\[0\]\.clips\[0\]\.length/,
    /tracks\[0\]\.clips\[1\]\.speed/,
    /tracks\[4\]\.clips\[0\]\.id is not unique/,
    /tracks\[4\]\.clips\[1\]\.id is not unique/,
    /tracks\[4\]\.clips\[2\]\.id is not unique/,
    /tracks\[4\]\.id is not unique/,
    /markers\[0\]\.frame/,
    /object of the track Ginger motion is missing/,
  ];
  assert.equal(result.warnings.length, expected.length);
  expected.forEach((text, index) => assert.match(result.warnings[index], text));
  const { sequence } = result.project.scene;
  assert.equal(sequence.tracks[0].clips.length, count - 2);
  assert.equal(sequence.tracks[1].objectId, null, "the track can be connected again");
  assert.equal(sequence.tracks.length, 4, "an ID is only used once");
  assert.equal(sequence.markers.length, markers.length - 1);

  const broken = parseProject({
    ...project,
    scene: { ...project.scene, sequence: { fps: 12 } },
  });
  assert.ok(broken.ok, "a broken timeline does not lose the scene");
  assert.equal(broken.warnings.length > 0, true);
});

test("models are kept while only the timeline uses them", async () => {
  const { scene, anna } = twoPeople();
  const film = withTracks(
    scene,
    createTrack("animation", "A", anna, [
      createAnimationClip({ start: 0, length: 9 }, { assetId: "guest", clip: "Dance" }),
    ]),
  );
  const project = { ...createProject("empty", "Guest"), scene: film };
  assert.ok(assetIdsInProject(project).has("guest"));
  const changed = replaceAssetIds(project, new Map([["guest", "host"]]));
  const [clip] = changed.scene.sequence.tracks[0].clips as AnimationClip[];
  assert.equal(clip.source.assetId, "host");
  assert.ok(!assetIdsInProject(changed).has("guest"));
});

test("a package brings back the whole timeline", async () => {
  const { scene, anna, ben } = twoPeople();
  const film = withTracks(
    scene,
    createTrack("animation", "A", anna, [
      personClip("Walk", 0, 90, { speed: 1.2, blendIn: 5 }),
      personClip("Idle", 90, 300, { blendIn: 12, reverse: true }),
    ]),
    createTrack("motion", "M", anna, [
      createMotionClip({ start: 0, length: 90 }, pose(-2), pose(2, 1)),
    ]),
    createTrack("animation", "B", ben, [personClip("Talk", 0, 300)]),
    createTrack("event", "E", null, [createEventClip({ start: 9, length: 3 }, "sound")]),
  );
  showProject({
    ...createProject("empty", "Package"),
    scene: {
      ...film,
      sequence: {
        ...film.sequence,
        range: { start: 10, end: 200 },
        markers: [createMarker(30, "dialogue", "Hello", "Notes")],
      },
    },
  });
  const project = readLiveProject();
  const data = await writePackage(
    project,
    project.assets.filter(hasFile).map((asset) => ({
      asset,
      // Packing large files needs the workers of a browser. The tests of the
      // package cover files.
      bundle: null,
      thumbnail: null,
    })),
  );
  const content = await readPackage(data);
  assert.equal(content.missing.length, 1);
  assert.deepEqual(content.warnings, []);
  assert.deepEqual(content.project.scene.sequence, project.scene.sequence);
  for (const time of [0, 1.5, 3, 7]) {
    assert.deepEqual(
      poseOfObject(content.project.scene, anna, time),
      poseOfObject(project.scene, anna, time),
    );
    assert.deepEqual(
      animationLayers(content.project.scene, anna, time),
      animationLayers(project.scene, anna, time),
    );
  }
});

/* Ready films */

test("the ready timelines have the right length and no problems", async () => {
  const lengths = {
    "talk-sequence": 30,
    "cats-sequence": 20,
    "walk-sequence": 15,
    "light-sequence": 15,
  };
  for (const id of sequenceIds) {
    const models = await makeModels(id);
    const scene = buildReadyScene(id, models);
    assert.equal(filmDuration(scene), lengths[id], id);
    assert.deepEqual(sequenceHints(scene), [], id);
    assert.ok(scene.film.shots.length >= 3 && scene.sequence.markers.length >= 3);
    const find = (assetId: string) =>
      [...models.values()].find((asset) => asset.id === assetId);
    for (const track of scene.sequence.tracks) {
      for (const clip of track.clips) {
        assert.equal(clipProblem(scene, track, clip, find), null, `${id} ${clip.name}`);
        assert.ok(clip.start + clip.length <= filmFrames(scene), `${id} ${clip.name}`);
      }
    }
    for (let time = 0; time < lengths[id]; time += 0.25) {
      const { position, focus } = filmPose(scene, time);
      assert.ok(position.y > 0.2 && Number.isFinite(focus), `${id} at ${time}`);
    }
  }
});

test("both cats walk through the room at their own times", async () => {
  const scene = buildReadyScene("cats-sequence", await makeModels("cats-sequence"));
  const place = (name: string, time: number) => {
    const object = Object.values(scene.objects).find((item) => item.name === name);
    assert.ok(object);
    return new Vector3(...poseOfObject(scene, object.id, time).position);
  };
  const moved = (name: string, from: number, to: number) =>
    place(name, from).distanceTo(place(name, to));
  assert.ok(moved("Ginger", 4, 10) > 2.5);
  assert.equal(moved("Smoky", 0, 11.5), 0);
  assert.ok(moved("Smoky", 11.5, 16) > 1.7);
  assert.equal(moved("Ginger", 10, 20), 0);
});

test("walk clips fit to the speed of the feet", async () => {
  for (const [file, foot, wanted] of [
    ["person-parts.glb", "FootL", WALK_SPEED.person],
    ["cat-parts.glb", "FrontPawL", WALK_SPEED.cat],
  ] as const) {
    const { scene, clips } = await load(file);
    const walk = clips.find(({ name }) => name === "Walk");
    const bone = scene.getObjectByName(foot);
    assert.ok(walk && bone);
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(walk).play();
    const steps = 200;
    const place = (index: number) => {
      mixer.setTime((index * walk.duration) / steps);
      scene.updateMatrixWorld(true);
      return bone.getWorldPosition(new Vector3()).z;
    };
    let last = place(0);
    const back: number[] = [];
    for (let index = 1; index <= steps; index += 1) {
      const next = place(index);
      if (next < last) back.push(((last - next) * steps) / walk.duration);
      last = next;
    }
    const mean = back.reduce((sum, speed) => sum + speed, 0) / back.length;
    assert.ok(Math.abs(mean - wanted) < 0.02, `${file}: ${mean}`);
  }

  // In the films, the steps go as far as the movement.
  for (const id of ["cats-sequence", "walk-sequence"] as const) {
    const { sequence } = buildReadyScene(id, await makeModels(id));
    const kind = id === "cats-sequence" ? "cat" : "person";
    for (const track of sequence.tracks) {
      const move = track.clips.find((clip) => clip.name === "Walk across");
      if (move?.kind !== "motion") continue;
      const steps = sequence.tracks
        .filter(({ objectId }) => objectId === track.objectId)
        .flatMap(({ clips }) => clips)
        .find((clip) => clip.kind === "animation" && clip.source.clip === "Walk");
      assert.ok(steps?.kind === "animation");
      assert.deepEqual([steps.start, steps.length], [move.start, move.length]);
      const speed = motionSpeed(move, sequence.fps);
      assert.ok(Math.abs(steps.speed * WALK_SPEED[kind] - speed) < 0.01);
    }
  }
});

test("all older starters still build without a timeline", async () => {
  for (const id of Object.keys(readyScenes) as ReadySceneId[]) {
    if ((sequenceIds as readonly string[]).includes(id)) continue;
    const scene = buildReadyScene(id, await makeModels(id));
    assert.equal(scene.sequence.tracks.length, 0, id);
    assert.ok(filmDuration(scene) > 0);
  }
  assert.equal(filmDuration(createProject("river", "River").scene), 15);
});

test("moving a marker back brings back the same project", async () => {
  const project = await readyProject("light-sequence");
  resetScene(project.scene);
  const before = useScene.getState().sequence;
  assert.ok(createMarker(5).id);
  addAnimation(null, { assetId: "none", clip: "x" });
  assert.equal(useScene.getState().sequence, before);
  undo();
  assert.equal(useScene.getState().sequence, before);
});
