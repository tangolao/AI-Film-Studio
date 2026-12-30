import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importFiles } from "../../src/assets/library";
import { assetIdsInAsset, assetIdsInProject } from "../../src/assets/references";
import { AssetInUseError, type AssetStorage } from "../../src/assets/storage";
import {
  hasFile,
  type AssetBundle,
  type AssetRecord,
  type ModelAsset,
} from "../../src/assets/types";
import { clearHistory } from "../../src/history/history";
import {
  ConflictError,
  planBackup,
  projectInfo,
  type Backup,
  type ProjectStorage,
  type StoredProject,
} from "../../src/project/storage";
import type { Project, ProjectInfo } from "../../src/project/types";
import { createRiverRunScene } from "../../src/scene/factory";
import type { SceneData } from "../../src/scene/types";
import { useEditor } from "../../src/store/useEditorStore";
import { useScene } from "../../src/store/useSceneStore";

export function resetScene(scene: SceneData = createRiverRunScene()) {
  useScene.setState(scene);
  useEditor.setState({ selectedIds: [], closedIds: [] });
  clearHistory();
}

export function objectNamed(name: string) {
  const object = Object.values(useScene.getState().objects).find(
    (item) => item.name === name,
  );
  assert.ok(object, `There is no object with the name ${name}`);
  return object;
}

/** Checks that each object is in the tree once and has the right parent. */
export function assertValidTree({ objects, rootIds }: SceneData) {
  const seen = new Set<string>();
  function visit(ids: string[], parentId: string | null) {
    for (const id of ids) {
      assert.ok(!seen.has(id), `${id} is in the tree twice`);
      seen.add(id);
      assert.equal(objects[id].parentId, parentId);
      visit(objects[id].childIds, id);
    }
  }
  visit(rootIds, null);
  assert.equal(seen.size, Object.keys(objects).length);
}

/** Storage in memory with the same rules as the browser database. */
export class MemoryStorage implements ProjectStorage {
  projects = new Map<string, StoredProject>();
  info = new Map<string, ProjectInfo>();
  saved: Backup[] = [];
  saveCount = 0;
  /** Set this to make every call fail. */
  failure: Error | null = null;

  private check() {
    if (this.failure) throw this.failure;
  }

  list = async () => {
    this.check();
    return [...this.info.values()];
  };

  load = async (id: string) => {
    this.check();
    return structuredClone(this.projects.get(id) ?? null);
  };

  save: ProjectStorage["save"] = async (project, expectedSaveId) => {
    this.check();
    const stored = this.projects.get(project.id);
    if ((stored?.saveId ?? null) !== expectedSaveId) throw new ConflictError();
    if (stored) {
      const own = this.saved.filter((item) => item.projectId === project.id);
      if (planBackup(own, Date.now()).shouldAdd) {
        this.addBackup(project.id, "regular", stored.data);
      }
    }
    this.saveCount += 1;
    const saveId = `save-${this.saveCount}`;
    this.projects.set(project.id, { saveId, data: structuredClone(project) });
    this.info.set(project.id, projectInfo(project));
    return saveId;
  };

  remove = async (id: string) => {
    this.check();
    this.projects.delete(id);
    this.info.delete(id);
    this.saved = this.saved.filter((item) => item.projectId !== id);
  };

  backups = async (id: string) => {
    this.check();
    return this.saved
      .filter((item) => item.projectId === id)
      .sort((a, b) => b.savedAt - a.savedAt);
  };

  keepDamaged = async (id: string) => {
    this.check();
    this.addBackup(id, "damaged", this.projects.get(id)?.data);
  };

  private addBackup(
    projectId: string,
    reason: Backup["reason"],
    data: unknown,
  ) {
    this.saved.push({ projectId, reason, data, savedAt: Date.now() });
  }
}

/** Asset storage in memory. It checks the projects like the real database. */
export class MemoryAssetStorage implements AssetStorage {
  records = new Map<string, AssetRecord>();
  files = new Map<string, AssetBundle>();
  thumbnails = new Map<string, Blob>();
  projects: MemoryStorage;
  /** Set this to make saving fail. */
  failure: Error | null = null;

  constructor(projects = new MemoryStorage()) {
    this.projects = projects;
  }

  list = async () => structuredClone([...this.records.values()]);
  fileHashes = async () => [...this.files.keys()];
  loadFile = async (hash: string) => this.files.get(hash) ?? null;
  loadThumbnail = async (id: string) => this.thumbnails.get(id) ?? null;

  save: AssetStorage["save"] = async (asset, bundle, thumbnail) => {
    if (this.failure) throw this.failure;
    this.records.set(asset.id, structuredClone(asset));
    if (bundle && hasFile(asset)) this.files.set(asset.fileHash, bundle);
    if (thumbnail) this.thumbnails.set(asset.id, thumbnail);
  };

  remove = async (id: string) => {
    const stored = [
      ...[...this.projects.projects.values()].map((item) => item.data),
      ...this.projects.saved.map((item) => item.data),
    ];
    if (stored.some((data) => assetIdsInProject(data).has(id))) {
      throw new AssetInUseError(["a saved project"]);
    }
    const user = [...this.records.values()].find(
      (item) => assetIdsInAsset(item).includes(id),
    );
    if (user) throw new AssetInUseError([`the ${user.type} ${user.name}`]);

    const hashOf = (item?: AssetRecord) =>
      item && hasFile(item) ? item.fileHash : null;
    const hash = hashOf(this.records.get(id));
    this.records.delete(id);
    this.thumbnails.delete(id);
    const isShared = [...this.records.values()].some(
      (item) => hashOf(item) === hash,
    );
    if (hash && !isShared) this.files.delete(hash);
  };
}

/** Makes a small HDR image with a bright spot. */
export function hdrFile(name: string, width = 16, height = 8) {
  const header = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`;
  const pixels = new Uint8Array(width * height * 4);
  for (let index = 0; index < pixels.length; index += 4) {
    pixels.set(index === 64 ? [255, 240, 200, 138] : [90, 120, 180, 128], index);
  }
  return { path: name, data: new Blob([header, pixels]) };
}

/** Reads one of the starter images. */
export function textureFile(name: string) {
  const file = new URL(
    `../../public/textures/starter/${name}`,
    import.meta.url,
  );
  return { path: name, data: new Blob([readFileSync(file)]) };
}

/** Reads one of the starter models as if the user chose it. */
export function starterFile(name: string) {
  const file = new URL(
    `../../public/models/starter/${name}`,
    import.meta.url,
  );
  return { path: name, data: new Blob([readFileSync(file)]) };
}

export async function importModel(name: string): Promise<ModelAsset> {
  const { added, existing } = await importFiles([starterFile(name)]);
  const [asset] = [...added, ...existing];
  assert.ok(asset?.type === "model");
  return asset;
}

/** Turns a new project into the shape of version 4, before cameras. */
export function toVersion4(project: Project) {
  const { film, render, sequence: _sequence, ...scene } = structuredClone(
    project.scene,
  );
  const { loop: _loop, ...timeline } = project.timeline;
  const { cameraId: _, ...camera } = project.camera;
  const {
    exportSource: _source,
    exportRatio: _ratio,
    exportCustom: _custom,
    ...oldRender
  } = render;
  return {
    ...structuredClone(project),
    schemaVersion: 4,
    camera,
    scene: {
      ...scene,
      render: oldRender,
      objects: Object.fromEntries(
        Object.entries(scene.objects).map(([id, { camera: data, ...object }]) => {
          assert.equal(data, null);
          return [id, object];
        }),
      ),
    },
    timeline: {
      ...timeline,
      shots: film.shots.map(({ id, name, duration, viewpoint }) => ({
        id,
        name,
        duration,
        camera: viewpoint,
      })),
    },
  };
}
