import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { SkinnedMesh } from "three";
import { facialTargets } from "../src/assets/analyzeModel";
import { findFile, groupFiles } from "../src/assets/bundle";
import { prepareModel, readModelFile, writeGlb } from "../src/assets/gltfFile";
import { createInstance } from "../src/assets/instance";
import {
  deleteAsset,
  duplicateAsset,
  importFiles,
  refreshLibrary,
  relinkAsset,
  startLibrary,
  updateAsset,
} from "../src/assets/library";
import { loadCheckedFile } from "../src/assets/modelCache";
import { loadModel } from "../src/assets/modelLoader";
import { AssetInUseError } from "../src/assets/storage";
import type { AssetRecord } from "../src/assets/types";
import { clearHistory, redo, undo } from "../src/history/history";
import { startSession } from "../src/project/session";
import {
  addAsset,
  deleteSelection,
  duplicateSelection,
  fitModelSize,
  groupSelection,
  select,
  setAnimation,
} from "../src/scene/actions";
import { createEmptyScene } from "../src/scene/factory";
import { useAssets } from "../src/store/useAssetStore";
import { useProject } from "../src/store/useProjectStore";
import { useScene } from "../src/store/useSceneStore";
import {
  assertValidTree,
  MemoryAssetStorage,
  objectNamed,
  resetScene,
  starterFile,
} from "./support/helpers";

let storage: MemoryAssetStorage;

const records = () => Object.values(useAssets.getState().records);
const objects = () => Object.values(useScene.getState().objects);
const json = (value: unknown) => new Blob([JSON.stringify(value)]);

async function importStarter(name: string): Promise<AssetRecord> {
  const { added } = await importFiles([starterFile(name)]);
  assert.equal(added.length, 1);
  return added[0];
}

beforeEach(async () => {
  storage = new MemoryAssetStorage();
  useAssets.setState({ records: {}, problems: {}, jobs: [], openId: null });
  useProject.setState({ assets: [] });
  await startLibrary(storage);
  resetScene(createEmptyScene());
});

/** A triangle with its points in a separate file and a texture. */
function createGltf(changes: object = {}) {
  const points = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const description = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: "VEC3",
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
    ],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    buffers: [{ uri: "data/shape.bin", byteLength: 36 }],
    ...changes,
  };
  return [
    { path: "ship/ship.gltf", data: json(description) },
    { path: "ship/data/shape.bin", data: new Blob([points]) },
    { path: "ship/notes.txt", data: new Blob(["not needed"]) },
  ];
}

test("an animated GLB keeps its bones, clips, and face shapes", async () => {
  const cat = await importStarter("cat.glb");
  assert.equal(cat.name, "cat");
  assert.equal(cat.format, "glb");
  assert.deepEqual(
    cat.model.clips.map((clip) => clip.name),
    ["Idle", "Walk", "Talk"],
  );
  assert.ok(cat.model.skeletons[0].bones.includes("Tail4"));
  assert.deepEqual(facialTargets(cat.model), ["blink", "mouthOpen", "smile"]);
  assert.ok(cat.model.triangles > 1000);
  assert.equal(cat.source.author, "AI Film Studio");
  assert.equal(storage.files.size, 1);
});

test("every starter model can be imported", async () => {
  const names = ["person", "chair", "table", "sofa", "bookshelf", "lamp", "tree", "pine", "living-room", "garden"];
  const result = await importFiles(names.map((name) => starterFile(`${name}.glb`)));
  assert.equal(result.failed, 0);
  assert.equal(result.added.length, names.length);
  for (const { model } of result.added) {
    assert.ok(Math.abs(model.bounds.min[1]) < 1.7);
  }
});

test("the same file is imported once, also with another name", async () => {
  await importStarter("chair.glb");
  const { added, existing } = await importFiles([
    { ...starterFile("chair.glb"), path: "seat.glb" },
  ]);
  assert.equal(added.length, 0);
  assert.equal(existing.length, 1);
  assert.equal(records().length, 1);
});

test("a GLTF file is stored with only the files that it uses", async () => {
  const { added } = await importFiles(createGltf());
  assert.equal(added[0].format, "gltf");
  const paths = storage.files.get(added[0].fileHash)?.files.map((f) => f.path);
  assert.deepEqual(paths, ["ship/ship.gltf", "ship/data/shape.bin"]);
});

test("a GLTF file without its shape data is refused with a clear reason", async () => {
  const [main] = createGltf();
  const { failed } = await importFiles([main]);
  assert.equal(failed, 1);
  assert.match(useAssets.getState().jobs[0].error ?? "", /data\/shape\.bin/);
  assert.equal(records().length, 0);
});

test("files are found by path, and by name when folders are lost", () => {
  const bundle = groupFiles([
    { path: "a/model.gltf", data: new Blob() },
    { path: "a/wood 1.png", data: new Blob() },
    { path: "b/wood 1.png", data: new Blob() },
    { path: "metal.png", data: new Blob() },
  ])[0];
  assert.equal(findFile(bundle, "wood%201.png")?.path, "a/wood 1.png");
  assert.equal(findFile(bundle, "../b/wood 1.png")?.path, "b/wood 1.png");
  assert.equal(findFile(bundle, "textures/metal.png")?.path, "metal.png");
  // Two files have this name, so a guess could be wrong.
  assert.equal(findFile(bundle, "c/wood 1.png"), undefined);
});

test("addresses on the internet are never loaded", async () => {
  const files = createGltf({
    images: [
      { uri: "https://example.com/a.png" },
      { uri: "//example.com/b.png" },
      { uri: "file:///etc/hosts" },
    ],
  });
  const model = await prepareModel({ main: files[0].path, files });
  model.release();
  assert.equal(model.missingFiles.length, 3);
  assert.doesNotMatch(String(model.content), /example\.com|file:/);

  const remote = createGltf({
    buffers: [{ uri: "https://example.com/shape.bin", byteLength: 36 }],
  });
  await assert.rejects(
    prepareModel({ main: remote[0].path, files: remote }),
    /https:\/\/example\.com/,
  );
});

test("damaged and unknown files do not stop other imports", async () => {
  const cut = new Blob([await starterFile("cat.glb").data.slice(0, 5000).arrayBuffer()]);
  const { added, failed } = await importFiles([
    { path: "text.glb", data: new Blob(["hello"]) },
    { path: "cut.glb", data: cut },
    { path: "old.gltf", data: json({ asset: { version: "1.0" } }) },
    { path: "new.gltf", data: json({ asset: { version: "2.0" }, extensionsRequired: ["ACME_magic"] }) },
    { path: "empty.gltf", data: json({ asset: { version: "2.0" }, scene: 0, scenes: [{}] }) },
    starterFile("chair.glb"),
  ]);
  assert.equal(failed, 5);
  assert.equal(added.length, 1);
  const errors = useAssets.getState().jobs.map((job) => job.error);
  assert.match(errors[1] ?? "", /incomplete/);
  assert.match(errors[3] ?? "", /ACME_magic/);
});

test("GLB files can be taken apart and put together", async () => {
  const data = await starterFile("chair.glb").data.arrayBuffer();
  const { json: content, binary } = readModelFile(data);
  const copy = readModelFile(writeGlb(content, binary).buffer);
  assert.deepEqual(copy.json, content);
  assert.deepEqual(copy.binary, binary);
});

test("a failed save leaves nothing behind", async () => {
  storage.failure = new DOMException("full", "QuotaExceededError");
  const { failed } = await importFiles([starterFile("chair.glb")]);
  assert.equal(failed, 1);
  assert.match(useAssets.getState().jobs[0].error ?? "", /no storage space/);
  assert.equal(records().length, 0);
});

test("changes and duplicates share the stored file", async () => {
  const chair = await importStarter("chair.glb");
  await updateAsset(chair.id, { name: "Red chair", tags: ["wood"] });
  await duplicateAsset(chair.id);
  assert.deepEqual(records().map((item) => item.name).sort(), [
    "Red chair",
    "Red chair copy",
  ]);
  assert.equal(storage.files.size, 1);

  // The file stays until its last asset is gone.
  await deleteAsset(chair.id);
  assert.equal(storage.files.size, 1);
  await deleteAsset(records()[0].id);
  assert.equal(storage.files.size, 0);
});

test("the library is the same after a restart", async () => {
  const chair = await importStarter("chair.glb");
  const before = structuredClone(records());
  useAssets.setState({ records: {} });
  await startLibrary(storage);
  assert.deepEqual(records(), before);
  assert.ok(await loadCheckedFile(chair.fileHash));
});

test("several objects use one asset, and every step can be undone", async () => {
  const cat = await importStarter("cat.glb");
  addAsset(cat);
  addAsset(cat);
  duplicateSelection();
  assert.equal(objects().length, 3);
  assert.equal(new Set(objects().map((item) => item.asset?.id)).size, 1);
  assert.equal(storage.files.size, 1);

  setAnimation(objectNamed("cat").id, { clip: "Walk", speed: 2, loop: false });
  assert.equal(objectNamed("cat 2").animation?.clip, "Idle");

  select(objects().map((item) => item.id));
  groupSelection();
  assertValidTree(useScene.getState());
  deleteSelection();
  assert.equal(objects().length, 0);

  for (let step = 0; step < 6; step += 1) undo();
  assert.equal(objects().length, 0);
  for (let step = 0; step < 5; step += 1) redo();
  assert.equal(objects().length, 4);
  assert.equal(objectNamed("cat").animation?.clip, "Walk");
  assertValidTree(useScene.getState());
});

test("models stand on the ground, and fitting the size is one undo step", async () => {
  const { added } = await importFiles(createGltf());
  const asset: AssetRecord = {
    ...added[0],
    model: {
      ...added[0].model,
      bounds: { min: [-50, -20, -50], max: [50, 180, 50] },
    },
  };
  addAsset(asset, [0, 0, 0]);
  const [object] = objects();
  // It is wider than 10 meters, so it keeps its own ground level.
  assert.deepEqual(object.transform.position, [0, 0, 0]);
  assert.deepEqual(object.transform.scale, [1, 1, 1]);

  fitModelSize(object.id, asset.model);
  assert.ok(Math.abs(objects()[0].transform.scale[1] - 0.01) < 1e-9);
  undo();
  assert.deepEqual(objects()[0].transform, object.transform);
});

test("copies of a model move independently", async () => {
  const file = starterFile("cat.glb");
  const model = await loadModel({ main: file.path, files: [file] });
  const first = createInstance(model);
  const second = createInstance(model);

  first.scene.getObjectByName("Head")?.position.set(9, 9, 9);
  assert.notEqual(second.scene.getObjectByName("Head")?.position.x, 9);
  assert.notEqual(model.scene.getObjectByName("Head")?.position.x, 9);

  const [a, b] = [first, second].map(
    ({ scene }) => scene.getObjectByName("Body") as SkinnedMesh,
  );
  assert.notEqual(a.skeleton, b.skeleton);
  assert.ok(first.scene.getObjectByName("Head") === a.skeleton.bones.find((bone) => bone.name === "Head"));
  // The heavy parts are shared.
  assert.equal(a.geometry, b.geometry);
  assert.equal(a.material, b.material);

  const [faceA, faceB] = [first, second].map(
    ({ scene }) => scene.getObjectByName("Face") as SkinnedMesh,
  );
  (faceA.morphTargetInfluences as number[])[0] = 1;
  assert.equal(faceB.morphTargetInfluences?.[0], 0);
});

test("an asset cannot be deleted while the scene or undo needs it", async () => {
  const chair = await importStarter("chair.glb");
  addAsset(chair);
  await assert.rejects(deleteAsset(chair.id), AssetInUseError);
  deleteSelection();
  await assert.rejects(deleteAsset(chair.id), /undo history/);
  clearHistory();
  await deleteAsset(chair.id);
  assert.equal(records().length, 0);
});

test("an asset cannot be deleted while a project or a backup needs it", async () => {
  const { projects } = storage;
  await startSession(projects);
  const chair = await importStarter("chair.glb");
  const scene = {
    objects: { a: { asset: { source: "library", id: chair.id } } },
  };
  projects.projects.set("other", { saveId: "x", data: { scene } });
  await assert.rejects(deleteAsset(chair.id), AssetInUseError);

  projects.projects.delete("other");
  projects.saved.push({ projectId: "other", savedAt: 0, reason: "damaged", data: { scene } });
  await assert.rejects(deleteAsset(chair.id), AssetInUseError);

  projects.saved = [];
  await deleteAsset(chair.id);
});

test("missing files are found and can be connected again", async () => {
  const chair = await importStarter("chair.glb");
  storage.files.clear();
  await refreshLibrary();
  assert.equal(useAssets.getState().problems[chair.fileHash], "missing");
  await assert.rejects(loadCheckedFile(chair.fileHash), /not in this browser/);

  assert.equal(
    await relinkAsset(chair.id, [starterFile("table.glb")]),
    "different",
  );
  assert.equal(storage.files.size, 0);
  assert.equal(
    await relinkAsset(chair.id, [starterFile("chair.glb")]),
    "restored",
  );
  assert.deepEqual(useAssets.getState().problems, {});

  assert.equal(
    await relinkAsset(chair.id, [starterFile("table.glb")], true),
    "replaced",
  );
  const [record] = records();
  assert.equal(record.id, chair.id);
  assert.equal(record.fileName, "table.glb");
});

test("a project describes an asset that the library does not have", async () => {
  const chair = await importStarter("chair.glb");
  addAsset(chair);
  storage.records.clear();
  storage.files.clear();
  useProject.setState({ assets: [chair] });
  await refreshLibrary();
  assert.equal(useAssets.getState().problems[chair.fileHash], "missing");
  // Connecting the file also brings the asset back under its old ID.
  await relinkAsset(chair.id, [starterFile("chair.glb")]);
  assert.equal(records()[0].id, chair.id);
});

test("damaged files are detected", async () => {
  const chair = await importStarter("chair.glb");
  const bundle = storage.files.get(chair.fileHash);
  assert.ok(bundle);
  bundle.files[0].data = new Blob(["changed"]);
  await assert.rejects(loadCheckedFile(chair.fileHash), /damaged/);
});
