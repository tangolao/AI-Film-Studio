import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  NoColorSpace,
  SkinnedMesh,
  SRGBColorSpace,
  Texture,
} from "three";
import { MAX_TEXTURE_SIDE, readImageHeader } from "../src/assets/imageFile";
import { createInstance } from "../src/assets/instance";
import {
  createMaterialAsset,
  deleteAsset,
  importFiles,
  importTextures,
  refreshLibrary,
  relinkAsset,
  startLibrary,
  updateAsset,
} from "../src/assets/library";
import { loadModel } from "../src/assets/modelLoader";
import { assetIdsInScene } from "../src/assets/references";
import { AssetInUseError } from "../src/assets/storage";
import type { ModelAsset, TextureAsset } from "../src/assets/types";
import { beginGesture, clearHistory, endGesture, redo, undo } from "../src/history/history";
import {
  applyMaterial,
  copyMaterial,
  linkSharedMaterial,
  makeMaterialUnique,
  pasteMaterial,
  resetMaterial,
  resetMaterialValue,
  restoreOriginal,
  setMaterialTexture,
  setMaterialType,
  setMaterialValues,
  shareMaterialOf,
} from "../src/materials/actions";
import { bindMaterials, findTextureHash } from "../src/materials/binder";
import { materialOf } from "../src/materials/changes";
import { LiveMaterial } from "../src/materials/liveMaterial";
import { describeParts, type ModelParts } from "../src/materials/parts";
import { materialPresets, presetStyle, starterTextures, type StarterTexture } from "../src/materials/presets";
import { createBaseMaterial, describeMaterial, gradientTexture } from "../src/materials/runtime";
import { parseStyle } from "../src/materials/schema";
import {
  blankStyle,
  createTextureSettings,
  lostByType,
  originalStyle,
  resolveStyle,
} from "../src/materials/style";
import { applySettings } from "../src/materials/textureCache";
import type { MaterialStyle, PartKey } from "../src/materials/types";
import { readLiveProject } from "../src/project/liveProject";
import { readPackage, writePackage } from "../src/project/package";
import { parseProjectText } from "../src/project/schema";
import {
  addAsset,
  addPrimitive,
  deleteSelection,
  duplicateSelection,
  select,
  setLocked,
} from "../src/scene/actions";
import { createEmptyScene } from "../src/scene/factory";
import { useAssets } from "../src/store/useAssetStore";
import { useHistory } from "../src/store/useHistoryStore";
import { useProject } from "../src/store/useProjectStore";
import { useScene } from "../src/store/useSceneStore";
import {
  importModel,
  MemoryAssetStorage,
  objectNamed,
  resetScene,
  starterFile,
  textureFile,
} from "./support/helpers";

let storage: MemoryAssetStorage;

const scene = () => useScene.getState();
const partOf = (objectId: string, part: PartKey = "material:0") => ({
  objectId,
  part,
});
const styleOf = (objectId: string, part: PartKey = "material:0") =>
  materialOf(scene(), partOf(objectId, part))?.style;
const undoCount = () => useHistory.getState().position;

async function importTexture(name = "wood-color.png"): Promise<TextureAsset> {
  const { added } = await importTextures([{ file: textureFile(name) }]);
  assert.ok(added[0]?.type === "texture");
  return added[0];
}

async function loadCat() {
  const file = starterFile("cat-parts.glb");
  return loadModel({ main: file.path, files: [file] });
}

function addCube(name = "Cube") {
  addPrimitive("cube");
  return objectNamed(name).id;
}

beforeEach(async () => {
  storage = new MemoryAssetStorage();
  useAssets.setState({ records: {}, problems: {}, jobs: [], openId: null });
  const now = new Date().toISOString();
  useProject.setState({
    id: "film",
    name: "Film",
    createdAt: now,
    modifiedAt: now,
    assets: [],
  });
  await startLibrary(storage);
  resetScene(createEmptyScene());
});

/* Scene data */

test("a change makes an own material, and undo removes it", () => {
  const cube = addCube();
  assert.deepEqual(scene().materials, {});
  setMaterialValues(partOf(cube), null, { roughness: 0.1 });
  assert.deepEqual(styleOf(cube)?.values, { roughness: 0.1 });
  assert.equal(styleOf(cube)?.base, "original");

  undo();
  assert.equal(styleOf(cube), undefined);
  assert.deepEqual(scene().materials, {});
  redo();
  assert.equal(styleOf(cube)?.values.roughness, 0.1);
});

test("a slider drag is one undo step", () => {
  const cube = addCube();
  const before = undoCount();
  beginGesture("Change roughness");
  for (let value = 0; value <= 1; value += 0.1) {
    setMaterialValues(partOf(cube), null, { roughness: value });
  }
  endGesture();
  assert.equal(undoCount(), before + 1);
  undo();
  assert.equal(styleOf(cube), undefined);
});

test("a copy of an object has its own materials", () => {
  const cube = addCube();
  setMaterialValues(partOf(cube), null, { color: "#ff0000" });
  duplicateSelection();
  const copy = objectNamed("Cube 2").id;
  setMaterialValues(partOf(copy), null, { color: "#00ff00" });
  assert.equal(styleOf(cube)?.values.color, "#ff0000");
  assert.equal(styleOf(copy)?.values.color, "#00ff00");
  assert.equal(Object.keys(scene().materials).length, 2);
});

test("a shared material changes everywhere until it is made unique", () => {
  const first = addCube();
  const second = addCube("Cube 2");
  setMaterialValues(partOf(first), null, { color: "#ff0000" });
  shareMaterialOf(partOf(first), "Paint");
  const id = scene().objects[first].materials["material:0"] as string;
  linkSharedMaterial(partOf(second), id);

  setMaterialValues(partOf(second), null, { color: "#0000ff" });
  assert.equal(styleOf(first)?.values.color, "#0000ff");

  // A duplicate also keeps the shared material.
  select([second]);
  duplicateSelection();
  const third = objectNamed("Cube 3").id;
  assert.equal(scene().objects[third].materials["material:0"], id);

  makeMaterialUnique(partOf(second));
  setMaterialValues(partOf(second), null, { color: "#ffffff" });
  assert.equal(styleOf(first)?.values.color, "#0000ff");
  assert.equal(styleOf(third)?.values.color, "#0000ff");
  assert.equal(styleOf(second)?.values.color, "#ffffff");
  undo();
  undo();
  assert.equal(scene().objects[second].materials["material:0"], id);
});

test("materials that nothing uses are removed and undo brings them back", () => {
  const cube = addCube();
  setMaterialValues(partOf(cube), null, { color: "#ff0000" });
  deleteSelection();
  assert.deepEqual(scene().materials, {});
  undo();
  assert.equal(styleOf(cube)?.values.color, "#ff0000");
});

test("reset goes back to the preset, and restore to the original", () => {
  const cube = addCube();
  const preset = blankStyle("toon", { color: "#123456", bands: 4 });
  assert.equal(applyMaterial([partOf(cube)], preset, "Ink"), true);
  setMaterialValues(partOf(cube), null, { color: "#ffffff", bands: 2 });

  resetMaterialValue(partOf(cube), null, "color");
  assert.deepEqual(styleOf(cube)?.values, { color: "#123456", bands: 2 });
  resetMaterial(partOf(cube));
  assert.deepEqual(styleOf(cube), preset);
  restoreOriginal(partOf(cube));
  assert.equal(styleOf(cube), undefined);

  // Without a preset, resetting the last change removes the material.
  setMaterialValues(partOf(cube), null, { roughness: 0 });
  resetMaterialValue(partOf(cube), null, "roughness");
  assert.equal(styleOf(cube), undefined);
});

test("locked objects keep their material", () => {
  const cube = addCube();
  setLocked([cube], true);
  setMaterialValues(partOf(cube), null, { roughness: 0 });
  assert.equal(applyMaterial([partOf(cube)], originalStyle, "X"), false);
  assert.equal(styleOf(cube), undefined);
});

test("copy and paste make an independent material", () => {
  const first = addCube();
  const second = addCube("Cube 2");
  setMaterialValues(partOf(first), null, { color: "#ff0000" });
  copyMaterial(partOf(first), null);
  pasteMaterial(partOf(second));
  setMaterialValues(partOf(first), null, { color: "#00ff00" });
  assert.equal(styleOf(second)?.values.color, "#ff0000");
});

test("textures and opacity turn on the values that they need", async () => {
  const cube = addCube();
  const wood = await importTexture();
  const settings = createTextureSettings(wood.id);
  setMaterialTexture(partOf(cube), null, "emissive", settings);
  setMaterialTexture(partOf(cube), null, "metalness", settings);
  setMaterialValues(partOf(cube), null, { opacity: 0.5 });
  assert.deepEqual(styleOf(cube)?.values, {
    emissive: "#ffffff",
    metalness: 1,
    opacity: 0.5,
    transparent: true,
  });
});

/* Schema */

test("styles with wrong data are refused, and unknown keys are ignored", () => {
  const good = blankStyle("physical", { ior: 1.4 }, { normal: createTextureSettings("a"), color: null });
  assert.deepEqual(parseStyle(JSON.parse(JSON.stringify(good)), "style"), good);

  const wrong: [object, RegExp][] = [
    [{ type: "gold" }, /type must be one of/],
    [{ base: "x" }, /base must be one of/],
    [{ values: { color: "red" } }, /color must be a color/],
    [{ values: { metalness: "1" } }, /metalness must be a number/],
    [{ values: { bands: 1 } }, /bands must be between/],
    [{ values: { transparent: 1 } }, /transparent must be true or false/],
    [{ textures: { color: { assetId: "../x" } } }, /assetId is not a valid ID/],
  ];
  for (const [change, message] of wrong) {
    assert.throws(() => parseStyle({ ...good, ...change }, "style"), message);
  }
  const extra = { ...good, values: { ...good.values, magic: 1 } };
  assert.deepEqual(parseStyle(extra, "style"), good);
});

test("every preset is valid and finds its textures", () => {
  const ids = new Map(
    (Object.keys(starterTextures) as StarterTexture[]).map((name) => [name, `id-${name}`]),
  );
  for (const preset of materialPresets) {
    const style = presetStyle(preset, ids);
    assert.deepEqual(parseStyle(JSON.parse(JSON.stringify(style)), preset.name), style);
    assert.equal(
      Object.keys(style.textures).length,
      Object.keys(preset.textures ?? {}).length,
    );
  }
});

/* Three.js materials */

test("the original material is copied, and unknown settings stay", () => {
  const original = new MeshPhysicalMaterial({ color: "#ff0000", sheen: 0.7 });
  original.normalScale.set(1, -1);
  const live = new LiveMaterial(
    { ...originalStyle, values: { color: "#00ff00", normalScale: 2 } },
    { original, startsAtBottom: false, findHash: () => null, onTextureError() {} },
  );
  const material = live.material as MeshPhysicalMaterial;
  assert.notEqual(material, original);
  assert.equal(material.sheen, 0.7);
  assert.equal(material.color.getHexString(), "00ff00");
  assert.deepEqual(material.normalScale.toArray(), [2, -2]);
  assert.equal(original.color.getHexString(), "ff0000");

  // A removed change brings the original value back into the same material.
  live.update(originalStyle);
  assert.equal(live.material, material);
  assert.equal(material.color.getHexString(), "ff0000");
  assert.deepEqual(material.normalScale.toArray(), [1, -1]);
});

test("a change of the type keeps what both types have", () => {
  const map = new Texture();
  const original = new MeshStandardMaterial({
    color: "#336699",
    map,
    transparent: true,
    opacity: 0.4,
    vertexColors: true,
    metalness: 1,
  });
  const convert = (type: MaterialStyle["type"]) =>
    createBaseMaterial({ base: "original", type }, original);
  const toon = convert("toon") as MeshToonMaterial;
  assert.ok(toon instanceof MeshToonMaterial);
  assert.equal(toon.map, map);
  assert.equal(toon.opacity, 0.4);
  assert.equal(toon.transparent, true);
  assert.equal(toon.vertexColors, true);
  assert.equal(toon.color.getHexString(), "336699");
  assert.ok(convert("unlit") instanceof MeshBasicMaterial);
  const physical = convert("physical");
  assert.ok(physical instanceof MeshPhysicalMaterial);
  assert.equal(physical.metalness, 1);

  const resolved = resolveStyle(originalStyle, describeMaterial(original));
  assert.deepEqual(lostByType(resolved, {}, "toon"), ["roughness", "metalness"]);
  assert.deepEqual(lostByType(resolved, {}, "physical"), []);
});

test("a blank material has nothing from the original", () => {
  const original = new MeshStandardMaterial({ map: new Texture(), vertexColors: true });
  const live = new LiveMaterial(blankStyle("toon", { bands: 2, shade: 0.5 }), {
    original,
    startsAtBottom: false,
    findHash: () => null,
    onTextureError() {},
  });
  const toon = live.material as MeshToonMaterial;
  assert.equal(toon.map, null);
  assert.equal(toon.vertexColors, false);
  assert.equal(toon.gradientMap, gradientTexture(2, 0.5));
  assert.deepEqual([...(gradientTexture(3, 0).image.data as Uint8Array)], [0, 128, 255]);
});

test("disposing a material keeps the textures of the model", () => {
  const map = new Texture();
  let disposed = 0;
  map.addEventListener("dispose", () => (disposed += 1));
  const original = new MeshStandardMaterial({ map });
  original.addEventListener("dispose", () => (disposed += 1));
  const live = new LiveMaterial(originalStyle, {
    original,
    startsAtBottom: false,
    findHash: () => null,
    onTextureError() {},
  });
  live.dispose();
  assert.equal(disposed, 0);
});

test("color textures use sRGB and all others do not", () => {
  const settings = createTextureSettings("a");
  const color = new Texture();
  applySettings(color, settings, "color", true);
  assert.equal(color.colorSpace, SRGBColorSpace);
  assert.equal(color.flipY, true);
  for (const slot of ["normal", "roughness", "metalness", "ao", "bump"] as const) {
    const data = new Texture();
    applySettings(data, settings, slot, false);
    assert.equal(data.colorSpace, NoColorSpace, slot);
    assert.equal(data.flipY, false);
  }
  // Moving a texture does not upload it again.
  const { version } = color;
  applySettings(color, { ...settings, offset: [0.5, 0], rotation: 1 }, "color", true);
  assert.equal(color.version, version);
  assert.equal(color.offset.x, 0.5);
  applySettings(color, { ...settings, wrap: "mirror" }, "color", true);
  assert.ok(color.version > version);
});

/* Characters */

test("the cat and the person have a material for each color", async () => {
  const names = async (file: string) => {
    const data = starterFile(file);
    const { scene: root, clips } = await loadModel({ main: file, files: [data] });
    assert.ok(clips.length >= 3);
    const parts = describeParts(root);
    // Textures work on every mesh.
    assert.ok(parts.meshes.every((mesh) => mesh.hasUv));
    return parts.materials.map((item) => item.name);
  };
  const cat = await names("cat-parts.glb");
  for (const name of ["Fur", "Stripes", "Light fur", "Irises", "Nose"]) {
    assert.ok(cat.includes(name), name);
  }
  const person = await names("person-parts.glb");
  for (const name of ["Skin", "Hair", "Shirt", "Trousers", "Shoes", "Irises"]) {
    assert.ok(person.includes(name), name);
  }
});

test("two cats have different colors and keep their bones and face", async () => {
  const cat = (await importModel("cat-parts.glb")) as ModelAsset;
  addAsset(cat);
  addAsset(cat);
  const model = await loadCat();
  const parts = describeParts(model.scene);
  const [first, second] = Object.keys(scene().objects);
  const copies = [createInstance(model), createInstance(model)];
  const stops = copies.map(({ scene: root }, index) =>
    bindMaterials([first, second][index], root, false),
  );
  const fur = parts.materials.findIndex((item) => item.name === "Fur");
  const part: PartKey = `material:${fur}`;
  const meshesOf = (index: number) => {
    const meshes: Mesh[] = [];
    copies[index].scene.traverse((node) => {
      if (node instanceof Mesh) meshes.push(node);
    });
    return meshes;
  };
  const furColors = (index: number) =>
    meshesOf(index)
      .filter((_, mesh) => parts.meshes[mesh].materials[0] === fur)
      .map((mesh) => (mesh.material as MeshStandardMaterial).color.getHexString());
  const orange = furColors(0)[0];

  setMaterialValues(partOf(first, part), parts, { color: "#222222" });
  setMaterialType(partOf(second, part), parts, "toon");
  setMaterialValues(partOf(second, part), parts, { color: "#eeeeee" });
  // The fur slot is also on the eyelids.
  assert.deepEqual(furColors(0), ["222222", "222222"]);
  assert.deepEqual(furColors(1), ["eeeeee", "eeeeee"]);
  assert.ok(meshesOf(1).some((mesh) => mesh.material instanceof MeshToonMaterial));

  // One mesh can be different from its slot.
  const eyelids = parts.meshes.findIndex((mesh) => mesh.name === "Eyelids");
  setMaterialValues(partOf(first, `mesh:${eyelids}`), parts, { color: "#ff00ff" });
  assert.deepEqual(furColors(0).sort(), ["222222", "ff00ff"]);

  const skinned = meshesOf(1).filter((mesh) => mesh instanceof SkinnedMesh);
  assert.equal(skinned.length, meshesOf(1).length);
  assert.ok(meshesOf(1)[eyelids].morphTargetInfluences?.length);

  // The model in the library never changes.
  assert.equal(describeParts(model.scene).materials[fur].values.color, `#${orange}`);
  while (undoCount() > 2) undo();
  assert.deepEqual(furColors(0), [orange, orange]);
  assert.deepEqual(furColors(1), [orange, orange]);
  assert.deepEqual(scene().materials, {});
  stops.forEach((stop) => stop());
});

test("a material for the whole object replaces those of its parts", async () => {
  const cat = await importModel("cat-parts.glb");
  addAsset(cat);
  const [id] = Object.keys(scene().objects);
  const parts: ModelParts = describeParts((await loadCat()).scene);
  setMaterialValues(partOf(id, "material:1"), parts, { color: "#222222" });
  applyMaterial([partOf(id, "all")], blankStyle("toon"), "Toon");
  assert.deepEqual(Object.keys(scene().objects[id].materials), ["all"]);
  // A change of one part then starts from the material of the whole object.
  setMaterialValues(partOf(id, "material:1"), parts, { color: "#ff0000" });
  assert.equal(styleOf(id, "material:1")?.type, "toon");
  assert.equal(styleOf(id, "all")?.values.color, undefined);
});

/* Texture library */

test("images are checked by their content", async () => {
  const png = await textureFile("wood-color.png").data.arrayBuffer();
  assert.deepEqual(readImageHeader(png), { format: "png", width: 512, height: 512 });

  const jpeg = new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 1, 0, 2, 0, 1, 1, 0x11, 0,
  ]);
  assert.deepEqual(readImageHeader(jpeg.buffer), { format: "jpeg", width: 512, height: 256 });

  const webp = new Uint8Array(30);
  webp.set(new TextEncoder().encode("RIFF"), 0);
  webp.set(new TextEncoder().encode("WEBPVP8X"), 8);
  webp.set([0xff, 1, 0, 0x3f, 0, 0], 24);
  assert.deepEqual(readImageHeader(webp.buffer), { format: "webp", width: 512, height: 64 });

  const huge = png.slice(0);
  new DataView(huge).setUint32(16, MAX_TEXTURE_SIDE + 1);
  assert.throws(() => readImageHeader(huge), /The limit is 16384/);
  assert.throws(() => readImageHeader(png.slice(0, 18)), /damaged/);
  assert.throws(() => readImageHeader(new TextEncoder().encode("<svg></svg> text").buffer), /Only PNG/);
});

test("textures are imported once and stay after a restart", async () => {
  const { added, failed } = await importFiles([
    textureFile("wood-color.png"),
    { path: "fake.png", data: new Blob(["not an image at all"]) },
  ]);
  assert.equal(added.length, 1);
  assert.equal(failed, 1);
  const again = await importFiles([{ ...textureFile("wood-color.png"), path: "b.png" }]);
  assert.equal(again.existing[0].id, added[0].id);

  useAssets.setState({ records: {} });
  await startLibrary(storage);
  assert.deepEqual(Object.keys(useAssets.getState().records), [added[0].id]);
});

test("a texture is safe while a material, the scene, or undo needs it", async () => {
  const wood = await importTexture();
  const style = blankStyle("standard", {}, { color: createTextureSettings(wood.id) });
  const material = await createMaterialAsset({ name: "Boards", style });
  await assert.rejects(deleteAsset(wood.id), /the material Boards/);
  await deleteAsset(material.id);

  const cube = addCube();
  applyMaterial([partOf(cube)], style, "Boards");
  assert.ok(assetIdsInScene(scene()).has(wood.id));
  await assert.rejects(deleteAsset(wood.id), AssetInUseError);
  restoreOriginal(partOf(cube));
  await assert.rejects(deleteAsset(wood.id), /undo history/);
  clearHistory();

  storage.projects.saved.push({
    projectId: "a",
    savedAt: 0,
    reason: "regular",
    data: { scene: { materials: { m: { style } } } },
  });
  await assert.rejects(deleteAsset(wood.id), AssetInUseError);
  storage.projects.saved = [];
  await deleteAsset(wood.id);
  assert.equal(storage.files.size, 0);
});

test("a change in the library does not change objects in a scene", async () => {
  const material = await createMaterialAsset({ name: "Red", style: blankStyle("standard", { color: "#ff0000" }) });
  const cube = addCube();
  applyMaterial([partOf(cube)], material.style, material.name);
  await updateAsset(material.id, { style: blankStyle("toon") });
  assert.equal(styleOf(cube)?.values.color, "#ff0000");
  await deleteAsset(material.id);
  assert.equal(styleOf(cube)?.values.color, "#ff0000");
});

test("a missing texture is reported and can be connected again", async () => {
  const wood = await importTexture();
  assert.equal(findTextureHash(wood.id), wood.fileHash);
  storage.files.clear();
  await refreshLibrary();
  assert.equal(findTextureHash(wood.id), null);
  assert.equal(await relinkAsset(wood.id, [textureFile("stone-color.png")]), "different");
  assert.equal(await relinkAsset(wood.id, [textureFile("wood-color.png")]), "restored");
  assert.equal(findTextureHash(wood.id), wood.fileHash);
  assert.equal(findTextureHash("unknown"), null);
});

/* Projects and packages */

async function createMaterialProject() {
  const wood = await importTexture();
  const cube = addCube();
  const style = blankStyle("physical", { clearcoat: 1 }, { color: createTextureSettings(wood.id) });
  applyMaterial([partOf(cube)], style, "Varnish");
  shareMaterialOf(partOf(cube), "Varnish");
  const second = addCube("Cube 2");
  linkSharedMaterial(partOf(second), scene().objects[cube].materials["material:0"] as string);
  return { wood, project: readLiveProject() };
}

test("materials and texture details are in the project file", async () => {
  const { wood, project } = await createMaterialProject();
  assert.deepEqual(project.assets, [wood]);
  const result = parseProjectText(JSON.stringify(project));
  assert.ok(result.ok, result.ok ? "" : result.message);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.project.scene, project.scene);
});

test("a package brings its textures and materials to another computer", async () => {
  const { wood, project } = await createMaterialProject();
  const data = await writePackage(project, [
    { asset: wood, bundle: storage.files.get(wood.fileHash) ?? null, thumbnail: null },
  ]);
  const content = await readPackage(data);
  assert.deepEqual(content.missing, []);
  assert.deepEqual(content.project.scene.materials, project.scene.materials);
  assert.equal(content.assets[0].asset.type, "texture");
  assert.equal(content.assets[0].bundle?.files[0].data.size, wood.size);
});
