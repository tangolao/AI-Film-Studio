import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  strFromU8,
  strToU8,
  unzipSync,
  zipSync,
  type Unzipped,
} from "three/examples/jsm/libs/fflate.module.js";
import {
  addPackedAssets,
  importFiles,
  startLibrary,
} from "../src/assets/library";
import { assetIdsInProject, replaceAssetIds } from "../src/assets/references";
import type { AssetRecord } from "../src/assets/types";
import { readLiveProject } from "../src/project/liveProject";
import {
  isSafePath,
  packageLimits,
  readPackage,
  writePackage,
} from "../src/project/package";
import { addAsset } from "../src/scene/actions";
import { createEmptyScene } from "../src/scene/factory";
import { useAssets } from "../src/store/useAssetStore";
import { useProject } from "../src/store/useProjectStore";
import {
  MemoryAssetStorage,
  resetScene,
  starterFile,
} from "./support/helpers";

let storage: MemoryAssetStorage;
let chair: AssetRecord;
let content: Uint8Array<ArrayBuffer>;

async function useEmptyLibrary() {
  storage = new MemoryAssetStorage();
  useAssets.setState({ records: {}, problems: {}, jobs: [] });
  await startLibrary(storage);
}

function packOpenProject() {
  const project = readLiveProject();
  return writePackage(
    project,
    project.assets.map((asset) => ({
      asset,
      bundle: storage.files.get(asset.fileHash) ?? null,
      thumbnail: new Blob(["picture"]),
    })),
  );
}

beforeEach(async () => {
  await useEmptyLibrary();
  const now = new Date().toISOString();
  useProject.setState({
    id: "film",
    name: "Package film",
    createdAt: now,
    modifiedAt: now,
    assets: [],
  });
  resetScene(createEmptyScene());
  [chair] = (await importFiles([starterFile("chair.glb")])).added;
  addAsset(chair);
  addAsset(chair);
  content = await packOpenProject();
});

/** Changes the files in a package and packs them again. */
function repack(change: (files: Unzipped) => void) {
  const files = unzipSync(content);
  change(files);
  return zipSync(files);
}

function changeManifest(
  // The tests write wrong data on purpose, so the type is open.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  change: (manifest: any) => void,
) {
  return repack((files) => {
    const manifest = JSON.parse(strFromU8(files["manifest.json"]));
    change(manifest);
    files["manifest.json"] = strToU8(JSON.stringify(manifest));
  });
}

test("a package has the project and each model file once", async () => {
  const names = Object.keys(unzipSync(content)).sort();
  assert.deepEqual(names, [
    `assets/${chair.fileHash}/0.glb`,
    "manifest.json",
    "project.json",
    `thumbnails/${chair.id}.webp`,
  ]);

  const result = await readPackage(content);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.project.scene, readLiveProject().scene);
  const [packed] = result.assets;
  assert.deepEqual(packed.asset, chair);
  assert.deepEqual(
    new Uint8Array(await (packed.bundle?.files[0].data as Blob).arrayBuffer()),
    new Uint8Array(await starterFile("chair.glb").data.arrayBuffer()),
  );
});

test("a package opens in an empty library with the same IDs", async () => {
  const { assets } = await readPackage(content);
  await useEmptyLibrary();
  const newIds = await addPackedAssets(assets);
  assert.equal(newIds.size, 0);
  assert.deepEqual(Object.keys(useAssets.getState().records), [chair.id]);
  assert.equal(storage.files.size, 1);
  assert.equal(storage.thumbnails.size, 1);
});

test("importing a package twice does not make duplicates", async () => {
  const { assets } = await readPackage(content);
  await addPackedAssets(assets);
  assert.equal(Object.keys(useAssets.getState().records).length, 1);
  assert.equal(storage.files.size, 1);
});

test("a file that is already here under another ID is used again", async () => {
  const { assets, project } = await readPackage(content);
  await useEmptyLibrary();
  const [own] = (await importFiles([starterFile("chair.glb")])).added;
  const newIds = await addPackedAssets(assets);
  assert.equal(newIds.get(chair.id), own.id);
  const next = replaceAssetIds(project, newIds);
  assert.deepEqual([...assetIdsInProject(next)], [own.id]);
  assert.equal(next.assets[0].id, own.id);
});

test("an ID that belongs to another file gets a new ID", async () => {
  const { assets } = await readPackage(content);
  await useEmptyLibrary();
  const [table] = (await importFiles([starterFile("table.glb")])).added;
  useAssets.setState({
    records: { [chair.id]: { ...table, id: chair.id } },
  });
  const newIds = await addPackedAssets(assets);
  assert.ok(newIds.has(chair.id));
});

test("models that are missing are named", async () => {
  storage.files.clear();
  const { missing, assets } = await readPackage(await packOpenProject());
  assert.deepEqual(missing, ["chair"]);
  assert.equal(assets[0].bundle, null);
});

test("files that are not packages are refused", async () => {
  await assert.rejects(readPackage(strToU8("hello")), /not a package/);
  await assert.rejects(readPackage(content.slice(0, 2000)), /not a package/);
  await assert.rejects(
    readPackage(zipSync({ "a.txt": strToU8("a") })),
    /list of files is missing/,
  );
  await assert.rejects(
    readPackage(changeManifest((data) => (data.format = "other"))),
    /not an AI Film Studio package/,
  );
  await assert.rejects(
    readPackage(changeManifest((data) => (data.packageVersion = 99))),
    /newer version/,
  );
  await assert.rejects(
    readPackage(repack((files) => delete files["project.json"])),
    /project is missing/,
  );
});

test("a changed model file is refused", async () => {
  const entry = `assets/${chair.fileHash}/0.glb`;
  await assert.rejects(
    readPackage(
      repack((files) => {
        files[entry][3000] ^= 1;
      }),
    ),
    /chair are damaged/,
  );
  await assert.rejects(
    readPackage(repack((files) => delete files[entry])),
    /chair are damaged/,
  );
});

test("unsafe paths are refused", async () => {
  for (const path of ["../a", "a/../../b", "/etc/a", "C:/a", "a\\b", "a\u0000", ""]) {
    assert.equal(isSafePath(path), false, path);
  }
  assert.equal(isSafePath("assets/ab..c/0.glb"), true);
  await assert.rejects(
    readPackage(repack((files) => (files["../../evil.txt"] = strToU8("x")))),
    /unsafe file path/,
  );
  await assert.rejects(
    readPackage(
      changeManifest((data) => (data.assets[0].files[0].path = "../x.glb")),
    ),
    /unsafe file path/,
  );
});

test("content that grows too much is refused before it is unpacked", async () => {
  await assert.rejects(
    readPackage(
      repack((files) => (files["bomb.bin"] = new Uint8Array(20 * 1024 * 1024))),
    ),
    /compressed too much/,
  );

  const limits = { ...packageLimits };
  try {
    packageLimits.total = 1000;
    await assert.rejects(readPackage(content), /too large/);
    Object.assign(packageLimits, limits, { entries: 2 });
    await assert.rejects(readPackage(content), /too many files/);
    Object.assign(packageLimits, limits, { file: 100 });
    await assert.rejects(readPackage(content), /larger than 1 GB/);
  } finally {
    Object.assign(packageLimits, limits);
  }
});
