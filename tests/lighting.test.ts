import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  strFromU8,
  unzipSync,
  zipSync,
} from "three/examples/jsm/libs/fflate.module.js";
import {
  addPackedAssets,
  createLightingAsset,
  deleteAsset,
  importFiles,
  startLibrary,
} from "../src/assets/library";
import { assetIdsInScene, replaceAssetIds } from "../src/assets/references";
import { AssetInUseError } from "../src/assets/storage";
import { hasFile } from "../src/assets/types";
import {
  beginGesture,
  clearHistory,
  endGesture,
  redo,
  undo,
} from "../src/history/history";
import {
  addLight,
  applyLighting,
  applyTimePreset,
  resetLight,
  resetLightValue,
  resetWorld,
  setEffect,
  setHour,
  setLightShadow,
  setLightTarget,
  setLightType,
  setLightValues,
  setRender,
  setSunShadow,
  setWorld,
  setWorldImage,
} from "../src/lighting/actions";
import { applySetup, lightsOf, readSetup } from "../src/lighting/changes";
import { kelvinToColor, mixColors } from "../src/lighting/color";
import { lightTarget, sunDirection } from "../src/lighting/direction";
import { decodeHdri, readHdriHeader } from "../src/lighting/hdri";
import { hdriSetup, lightingPresets } from "../src/lighting/presets";
import { parseSetup } from "../src/lighting/schema";
import {
  activeShadows,
  MAX_SHADOW_LIGHTS,
  shadowMemory,
  shadowResolution,
} from "../src/lighting/shadows";
import { paintPanorama, panoramaKey } from "../src/lighting/sky";
import { moodAt, timePresets, withTimePreset } from "../src/lighting/timeOfDay";
import { lightTypes } from "../src/lighting/types";
import {
  createLightSettings,
  defaultShadow,
  newWorld,
  riverWorld,
  studioWorld,
} from "../src/lighting/values";
import {
  buildReadyScene,
  modelsOf,
  readyScenes,
  type ReadySceneId,
} from "../src/project/readyScenes";
import { readLiveProject, showProject } from "../src/project/liveProject";
import { readPackage, writePackage } from "../src/project/package";
import { parseProject } from "../src/project/schema";
import { createProject } from "../src/project/templates";
import { hasEffects } from "../src/rendering/imageEffects";
import { defaultRender } from "../src/rendering/settings";
import {
  deleteSelection,
  duplicateSelection,
  groupSelection,
  select,
  setLocked,
  setTransforms,
} from "../src/scene/actions";
import { createEmptyScene, createRiverRunScene } from "../src/scene/factory";
import { matrixToTransform, worldMatrix } from "../src/scene/matrices";
import type { SceneData } from "../src/scene/types";
import { useAssets } from "../src/store/useAssetStore";
import { useHistory } from "../src/store/useHistoryStore";
import { useProject } from "../src/store/useProjectStore";
import { useScene } from "../src/store/useSceneStore";
import { useUi } from "../src/store/useUiStore";
import {
  hdrFile,
  importModel,
  MemoryAssetStorage,
  resetScene,
  toVersion4,
} from "./support/helpers";

const scene = () => useScene.getState();
const lightNamed = (name: string) => {
  const object = Object.values(scene().objects).find(
    (item) => item.name === name,
  );
  assert.ok(object?.light, `There is no light with the name ${name}`);
  return { ...object, light: object.light };
};
const near = (actual: number[], expected: number[], text?: string) =>
  actual.forEach((value, index) =>
    assert.ok(
      Math.abs(value - expected[index]) < 1e-6,
      `${text ?? "Vector"}: ${actual.join()} is not ${expected.join()}`,
    ),
  );

let storage: MemoryAssetStorage;

beforeEach(async () => {
  storage = new MemoryAssetStorage();
  useAssets.setState({ records: {}, problems: {}, jobs: [] });
  await startLibrary(storage);
  const now = new Date().toISOString();
  useProject.setState({
    id: "film",
    name: "Film",
    createdAt: now,
    modifiedAt: now,
    assets: [],
  });
  resetScene(createEmptyScene());
});

/** Answers the next question of the studio. */
function answerWith(action: string) {
  let asked = 0;
  useUi.setState({
    ask: async () => {
      asked += 1;
      return { action, text: "" };
    },
  });
  return () => asked;
}

/* Lights */

test("every light type can be added, saved, and undone", () => {
  for (const type of lightTypes) addLight(type);
  assert.equal(lightsOf(scene()).length, lightTypes.length);

  const result = parseProject(JSON.parse(JSON.stringify(readLiveProject())));
  assert.ok(result.ok && result.warnings.length === 0);
  assert.deepEqual(result.project.scene.objects, scene().objects);

  for (const _ of lightTypes) undo();
  assert.equal(lightsOf(scene()).length, 0);
  redo();
  assert.equal(lightsOf(scene()).length, 1);
});

test("a copy of a light has its own settings", () => {
  addLight("spot");
  duplicateSelection();
  const copy = lightNamed("Spot light 2");
  setLightValues(copy.id, { intensity: 5 });
  setLightShadow(copy.id, { radius: 9 });
  assert.equal(lightNamed("Spot light").light.intensity, 80);
  assert.equal(lightNamed("Spot light").light.shadow.radius, 2);
  assert.equal(lightNamed("Spot light 2").light.shadow.radius, 9);
});

test("lights can be grouped and deleted like other objects", () => {
  addLight("point");
  addLight("ambient");
  select(lightsOf(scene()));
  groupSelection();
  const [group] = scene().rootIds;
  assert.equal(scene().objects[group].childIds.length, 2);
  deleteSelection();
  assert.deepEqual(scene().objects, {});
  undo();
  assert.equal(lightsOf(scene()).length, 2);
});

test("a locked light does not change", () => {
  addLight("spot");
  const before = lightNamed("Spot light");
  setLocked([before.id], true);
  setLightValues(before.id, { intensity: 1 });
  setLightTarget(before.id, [9, 0, 9]);
  setLightType(before.id, "point");
  assert.deepEqual(lightNamed("Spot light").light, before.light);
});

test("a drag of a light setting is one undo step", () => {
  addLight("point");
  const { id } = lightNamed("Point light");
  const before = useHistory.getState().position;
  beginGesture("Change brightness");
  for (const intensity of [30, 40, 50]) setLightValues(id, { intensity });
  endGesture();
  assert.equal(useHistory.getState().position, before + 1);
  undo();
  assert.equal(lightNamed("Point light").light.intensity, 20);
});

test("one value or the whole light can be reset", () => {
  addLight("spot");
  const { id, light: start } = lightNamed("Spot light");
  setLightValues(id, { color: "#ff0000", kelvin: 2000, intensity: 3 });
  resetLightValue(id, "intensity");
  assert.equal(lightNamed("Spot light").light.intensity, start.intensity);
  assert.equal(lightNamed("Spot light").light.color, "#ff0000");
  resetLight(id);
  assert.deepEqual(lightNamed("Spot light").light, start);
});

test("a light points at its target, also inside a turned group", () => {
  addLight("spot");
  const { id } = lightNamed("Spot light");
  select([id]);
  groupSelection();
  const [group] = scene().rootIds;
  setTransforms(
    new Map([
      [group, { position: [2, 1, 0], rotation: [0.3, 1.1, -0.4], scale: [1, 1, 1] }],
    ]),
  );
  setLightTarget(id, [1, 0.5, -3]);
  near(lightTarget(scene(), id, 0) ?? [], [1, 0.5, -3], "Target");
  // Straight down has no clear "up", which must not break the rotation.
  const [x, , z] = matrixToTransform(worldMatrix(scene(), id, 0)).position;
  setLightTarget(id, [x, 0, z]);
  near(lightTarget(scene(), id, 0) ?? [], [x, 0, z], "Target below");
});

test("the sun of the first versions keeps its direction", () => {
  const { azimuth, elevation } = studioWorld.sun;
  const old = [4, 7, 3].map((value) => value / Math.hypot(4, 7, 3));
  sunDirection(azimuth, elevation)
    .toArray()
    .forEach((value, axis) => assert.ok(Math.abs(value - old[axis]) < 1e-3));
});

/* Shadows */

test("the number of shadows has a limit, and no light is removed", () => {
  setWorld("sun", { enabled: false });
  for (let index = 0; index < MAX_SHADOW_LIGHTS + 2; index += 1) {
    addLight("spot");
  }
  assert.equal(lightsOf(scene()).length, MAX_SHADOW_LIGHTS + 2);
  assert.equal(activeShadows(scene()).length, MAX_SHADOW_LIGHTS);
  const last = lightsOf(scene()).at(-1) as string;
  setLightShadow(last, { enabled: true });
  assert.equal(scene().objects[last].light?.shadow.enabled, false);
  setWorld("sun", { enabled: true });
  assert.equal(scene().environment.sun.enabled, false);
});

test("shadow memory follows the quality and the light type", () => {
  const { render } = scene();
  assert.equal(shadowResolution(defaultShadow, render), 1024);
  assert.equal(shadowResolution(defaultShadow, render, 512), 512);
  assert.equal(
    shadowResolution({ ...defaultShadow, resolution: 4096 }, render),
    4096,
  );
  setWorld("sun", { enabled: false });
  addLight("point");
  assert.equal(shadowMemory(scene()), 0);
  setLightShadow(lightNamed("Point light").id, { enabled: true });
  assert.equal(shadowMemory(scene()), 1024 * 1024 * 4 * 6);
  setRender({ shadowQuality: "low" });
  assert.equal(shadowMemory(scene()), 512 * 512 * 4 * 6);
});

/* World */

test("world and render settings are saved and can be undone", () => {
  setWorld("fog", { mode: "exponential", density: 0.2 });
  setWorld("sky", { top: "#112233" });
  setSunShadow({ strength: 0.4 });
  setRender({ toneMapping: "agx", exposure: 1.7, exportSize: 1440 });
  setEffect("bloom", { enabled: true, strength: 2 });

  const result = parseProject(JSON.parse(JSON.stringify(readLiveProject())));
  assert.ok(result.ok && result.warnings.length === 0);
  assert.deepEqual(result.project.scene.environment, scene().environment);
  assert.deepEqual(result.project.scene.render, scene().render);

  while (useHistory.getState().position > 0) undo();
  assert.deepEqual(scene().environment, createEmptyScene().environment);
  assert.deepEqual(scene().render, defaultRender);
});

test("a part of the world goes back to the start of its scene", () => {
  resetScene(createRiverRunScene());
  setWorld("fog", { far: 90 });
  resetWorld("fog");
  assert.deepEqual(scene().environment.fog, riverWorld.fog);
  assert.equal(scene().environment.preset, "river");
  assert.equal(scene().environment.altitude, 1.1);
});

test("the time of day blends without jumps, also around midnight", () => {
  for (let hour = 0; hour <= 24; hour += 0.25) {
    const [now, next] = [moodAt(hour), moodAt(hour + 0.02)];
    const turn = Math.abs(((next.sun.azimuth - now.sun.azimuth + 540) % 360) - 180);
    assert.ok(turn < 5, `The sun jumps at ${hour}`);
    assert.ok(Math.abs(next.sun.intensity - now.sun.intensity) < 0.2);
    assert.match(now.sky.top, /^#[0-9a-f]{6}$/);
  }
  assert.deepEqual(moodAt(24), moodAt(0));
});

test("time presets keep other settings and can be edited", () => {
  setWorld("fog", { mode: "linear", far: 44 });
  setSunShadow({ radius: 7 });
  for (const { id, name } of timePresets) {
    applyTimePreset(id, name);
    const { fog, sun, background } = scene().environment;
    assert.equal(fog.far, 44);
    assert.equal(sun.shadow.radius, 7);
    assert.equal(background.mode, "sky");
  }
  setHour(18.5);
  assert.equal(scene().environment.hour, 18.5);
  setWorld("sun", { intensity: 9 });
  assert.equal(scene().environment.hour, null);
});

test("the drawn sky is bright near the sun and has no invalid numbers", () => {
  const world = withTimePreset(newWorld, "sunset");
  const texture = paintPanorama("sky", world);
  const { data, width, height } = texture.image as {
    data: Uint16Array;
    width: number;
    height: number;
  };
  assert.equal(data.length, width * height * 4);
  // In half floats, 0x7c00 and above is infinity or not a number.
  assert.ok(data.every((value) => value < 0x7c00));
  let brightest = 0;
  for (let index = 0; index < data.length; index += 4) {
    if (data[index] > data[brightest]) brightest = index;
  }
  const column = (brightest / 4) % width;
  const row = Math.floor(brightest / 4 / width);
  const longitude = ((column + 0.5) / width - 0.5) * Math.PI * 2;
  const latitude = ((row + 0.5) / height - 0.5) * Math.PI;
  const { x, y, z } = sunDirection(world.sun.azimuth, world.sun.elevation);
  const dot =
    Math.cos(latitude) * Math.cos(longitude) * x +
    Math.sin(latitude) * y +
    Math.cos(latitude) * Math.sin(longitude) * z;
  assert.ok(dot > 0.99);
  assert.notEqual(
    panoramaKey("sky", world),
    panoramaKey("sky", withTimePreset(world, "night")),
  );
  assert.equal(panoramaKey("studio", world), "studio");
});

test("light colors follow the temperature", () => {
  assert.match(kelvinToColor(2000), /^#ff/);
  assert.match(kelvinToColor(10_000), /ff$/);
  assert.equal(mixColors("#000000", "#ffffff", 0.5), "#808080");
});

/* Presets */

test("all presets are valid lightings", () => {
  assert.equal(lightingPresets.length, 12);
  for (const { id, setup } of lightingPresets) {
    assert.deepEqual(parseSetup(setup, id), setup);
    for (const { name, light, transform } of setup.lights) {
      const target = applySetup(createEmptyScene(), setup, id, {
        center: [0, 0, 0],
        replaceLights: false,
      });
      const lightId = lightsOf(target.scene).find(
        (item) => target.scene.objects[item].name === name,
      );
      const point = lightTarget(target.scene, lightId as string, 0);
      // Key and fill lights point at the subject and never at the sky.
      assert.ok(point && point[1] < 2 && light.aimDistance > 0, name);
      assert.ok(transform.position[1] > 0, name);
    }
  }
});

test("a preset asks before it replaces lights", async () => {
  addLight("point");
  const count = answerWith("keep");
  const { setup, name } = lightingPresets[0];
  await applyLighting(setup, name);
  assert.equal(count(), 1);
  assert.equal(lightsOf(scene()).length, 4);
  undo();
  assert.equal(lightsOf(scene()).length, 1);

  answerWith("replace");
  await applyLighting(setup, name);
  assert.deepEqual(
    lightsOf(scene()).map((id) => scene().objects[id].name),
    ["Key light", "Fill light", "Rim light"],
  );
  // The group of the last preset also goes away.
  await applyLighting(lightingPresets[1].setup, "Second");
  assert.equal(scene().rootIds.length, 1);
  undo();
  undo();
  assert.equal(lightNamed("Point light").light.type, "point");
});

test("replacing lights keeps locked lights and objects inside a light", async () => {
  addLight("point");
  addLight("spot");
  setLocked([lightNamed("Point light").id], true);
  answerWith("replace");
  await applyLighting(lightingPresets[0].setup, "Studio");
  assert.ok(lightNamed("Point light"));
  assert.equal(lightsOf(scene()).length, 4);
});

test("a lighting can be read back and used in another scene", () => {
  const { setup } = lightingPresets[0];
  const lit = applySetup(createEmptyScene(), setup, "Studio", {
    center: [3, 0, 1],
    replaceLights: false,
  }).scene;
  const read = readSetup(lit, (id) =>
    matrixToTransform(worldMatrix(lit, id, 0)),
  );
  assert.equal(read.lights.length, 3);
  near(read.lights[0].transform.position, [5.6, 3.4, 4.2], "Key light");
  assert.deepEqual(read.world, setup.world);
  assert.deepEqual(parseSetup(read, "setup"), read);
});

test("a lighting in the library keeps its HDR image", async () => {
  const image = await importHdr();
  const setup = hdriSetup(image);
  const asset = await createLightingAsset({ name: "Mine", setup }, null);
  assert.deepEqual((await storage.list()).find(({ id }) => id === asset.id), asset);
  await assert.rejects(deleteAsset(image), AssetInUseError);
  await deleteAsset(asset.id);
  await deleteAsset(image);
  assert.deepEqual(useAssets.getState().records, {});
});

/* HDR images */

async function importHdr(name = "sky.hdr") {
  const { added, existing } = await importFiles([hdrFile(name)]);
  const [asset] = [...added, ...existing];
  assert.equal(asset?.type, "hdri");
  return asset.id;
}

test("HDR images are checked before they are stored", async () => {
  const good = await hdrFile("a.hdr").data.arrayBuffer();
  assert.deepEqual(readHdriHeader(good), { format: "hdr", width: 16, height: 8 });
  const texture = await decodeHdri(good);
  assert.equal((texture.image.data as Uint16Array).length, 16 * 8 * 4);

  const bad: [string, RegExp][] = [
    ["not an image", /Only HDR and EXR/],
    ["#?RADIANCE\nnothing", /damaged/],
    ["#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 9000 +X 18000\n", /limit is/],
    ["#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 100 +X 100\n", /twice as wide/],
    ["#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n+Y 100 +X 200\n", /turned/],
  ];
  for (const [text, message] of bad) {
    const { buffer } = new TextEncoder().encode(text);
    assert.throws(() => readHdriHeader(buffer), message);
  }
  const { failed } = await importFiles([
    { path: "broken.hdr", data: new Blob([good.slice(0, 80)]) },
  ]);
  assert.equal(failed, 1);
  assert.equal(storage.files.size, 0);
});

test("a full storage does not leave a broken HDR image behind", async () => {
  storage.failure = new DOMException("Full", "QuotaExceededError");
  const { failed } = await importFiles([hdrFile("sky.hdr")]);
  assert.equal(failed, 1);
  assert.deepEqual(useAssets.getState().records, {});
  assert.ok(useAssets.getState().jobs[0].error);
});

test("an HDR image is protected while a scene or undo needs it", async () => {
  const image = await importHdr();
  setWorldImage(image);
  assert.equal(scene().environment.background.mode, "image");
  assert.equal(scene().environment.reflections.source, "image");
  assert.ok(assetIdsInScene(scene()).has(image));
  await assert.rejects(deleteAsset(image), AssetInUseError);

  setWorldImage(null);
  assert.equal(scene().environment.background.mode, "color");
  await assert.rejects(deleteAsset(image), AssetInUseError);
  clearHistory();
  await deleteAsset(image);
  assert.equal(storage.files.size, 0);
});

function packProject(withFiles = true) {
  const project = readLiveProject();
  return writePackage(
    project,
    project.assets.filter(hasFile).map((asset) => ({
      asset,
      bundle: withFiles ? (storage.files.get(asset.fileHash) ?? null) : null,
      thumbnail: null,
    })),
  );
}

test("a package brings its HDR image to another browser", async () => {
  setWorldImage(await importHdr());
  addLight("spot");
  const content = await packProject();
  const { project, assets, missing } = await readPackage(content);
  assert.deepEqual(missing, []);
  assert.deepEqual(project.scene, structuredClone(readLiveProject().scene));

  // The other library already has the same file with its own ID.
  storage = new MemoryAssetStorage();
  useAssets.setState({ records: {}, problems: {}, jobs: [] });
  await startLibrary(storage);
  const own = await importHdr("other name.hdr");
  const next = replaceAssetIds(project, await addPackedAssets(assets));
  assert.equal(next.scene.environment.image, own);
  assert.equal(storage.files.size, 1);
});

test("a package with a changed HDR image is refused", async () => {
  setWorldImage(await importHdr());
  const files = unzipSync(await packProject());
  const entry = Object.keys(files).find((name) => name.startsWith("assets/"));
  files[entry as string][90] ^= 0xff;
  await assert.rejects(readPackage(zipSync(files)), /damaged/);
});

test("a scene with a missing HDR image still opens", async () => {
  setWorldImage(await importHdr());
  const project = readLiveProject();
  const { missing } = await readPackage(await packProject(false));
  assert.deepEqual(missing, ["sky"]);

  storage = new MemoryAssetStorage();
  useAssets.setState({ records: {}, problems: {}, jobs: [] });
  await startLibrary(storage);
  const result = parseProject(project);
  assert.ok(result.ok);
  showProject(result.project);
  assert.equal(scene().environment.image, project.scene.environment.image);
  // The description stays in the project, so the file can come back later.
  assert.equal(readLiveProject().assets.length, 1);
});

/* Projects */

function oldProject(template: "empty" | "river", sunlight: number) {
  const { scene: data, ...project } = toVersion4(
    createProject(template, "Old film"),
  );
  const { render: _, ...old } = data;
  return {
    ...project,
    schemaVersion: 3,
    scene: {
      ...old,
      objects: Object.fromEntries(
        Object.entries(data.objects).map(([id, object]) => {
          const { light, castShadow, receiveShadow, ...rest } = object;
          assert.ok(light === null && castShadow && receiveShadow);
          return [id, rest];
        }),
      ),
      environment: { preset: template, sunlight, altitude: 1.4 },
    },
  };
}

test("projects of version 3 keep their look", () => {
  for (const template of ["empty", "river"] as const) {
    const result = parseProject(oldProject(template, 4.5));
    assert.ok(result.ok, result.ok ? "" : result.message);
    assert.deepEqual(result.warnings, []);
    const { environment, render } = result.project.scene;
    const world = template === "river" ? riverWorld : studioWorld;
    assert.deepEqual(environment, {
      ...world,
      sun: { ...world.sun, intensity: 4.5 },
      preset: template,
      altitude: 1.4,
    });
    assert.equal(environment.sun.shadow.enabled, false);
    assert.equal(environment.reflections.source, "none");
    assert.deepEqual(render, defaultRender);
    assert.equal(hasEffects(render.effects, true, null), false);
  }
});

test("damaged light data is replaced and never loses the film", () => {
  addLight("spot");
  addLight("point");
  const project = JSON.parse(JSON.stringify(readLiveProject()));
  const [spot, point] = lightsOf(scene());
  project.scene.objects[spot].light.intensity = "bright";
  project.scene.objects[point].light = null;
  project.scene.environment.fog.density = -4;
  project.scene.render.toneMapping = "magic";
  const result = parseProject(project);
  assert.ok(result.ok, result.ok ? "" : result.message);
  assert.equal(result.warnings.length, 4);
  const next = result.project.scene;
  assert.deepEqual(next.objects[spot].light, createLightSettings("spot"));
  assert.deepEqual(next.objects[point].light, createLightSettings("point"));
  assert.deepEqual(next.environment.fog, studioWorld.fog);
  assert.deepEqual(next.render, defaultRender);
  assert.equal(next.environment.altitude, 1.1);
});

test("the package JSON of a lit scene has no Three.js data", async () => {
  addLight("directional");
  const files = unzipSync(await packProject());
  const text = strFromU8(files["project.json"]);
  assert.ok(!/uuid|matrix/.test(text));
  assert.deepEqual(
    JSON.parse(text).scene,
    JSON.parse(JSON.stringify(readLiveProject().scene)),
  );
});

/* Ready scenes */

test("all ready scenes are valid projects with real lights", async () => {
  const sets: Record<string, SceneData> = {};
  for (const id of Object.keys(readyScenes) as ReadySceneId[]) {
    const models = new Map();
    for (const file of new Set(modelsOf(id))) {
      models.set(file, await importModel(file));
    }
    const built = buildReadyScene(id, models);
    resetScene(built);
    const result = parseProject(JSON.parse(JSON.stringify(readLiveProject())));
    assert.ok(result.ok, result.ok ? "" : `${id}: ${result.message}`);
    assert.deepEqual(result.warnings, []);
    assert.equal(result.project.assets.length, new Set(modelsOf(id)).size);
    assert.ok(activeShadows(built).length >= 1, id);
    assert.ok(activeShadows(built).length <= 3, id);
    sets[id] = built;
  }
  // The night room hides the bright panel behind the window.
  assert.ok(
    Object.values(sets["night-room"].materials).some(
      ({ name, style }) => name === "Hidden sky glow" && style.values.opacity === 0,
    ),
  );
  const [day, golden] = [sets.garden, sets["golden-garden"]];
  assert.ok(golden.environment.sun.elevation < day.environment.sun.elevation);
});
