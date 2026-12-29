import assert from "node:assert/strict";
import { test } from "node:test";
import { migrateProject } from "../src/project/migrations";
import { parseProject, parseProjectText } from "../src/project/schema";
import { planBackup } from "../src/project/storage";
import { createProject } from "../src/project/templates";
import { SCHEMA_VERSION, type Project } from "../src/project/types";
import type {
  MaterialAsset,
  ModelAsset,
  TextureAsset,
} from "../src/assets/types";
import { assignStyle } from "../src/materials/changes";
import { blankStyle, createTextureSettings } from "../src/materials/style";
import {
  createGroup,
  createModelObject,
  createPrimitive,
} from "../src/scene/factory";
import { insertObject, moveObjects } from "../src/scene/operations";
import {
  durationOf,
  shotIndexAt,
  shotStart,
} from "../src/timeline/timeline";
import { toVersion4 } from "./support/helpers";

const exampleAsset: ModelAsset = {
  id: "ship",
  type: "model",
  name: "Ship",
  category: "vehicles",
  tags: ["water"],
  description: "",
  fileName: "ship.glb",
  format: "glb",
  size: 1234,
  fileHash: "ab".repeat(32),
  hasThumbnail: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  modifiedAt: "2026-01-01T00:00:00.000Z",
  source: { origin: "import", author: "Ada", license: "CC0", url: "" },
  model: {
    bounds: { min: [-1, 0, -1], max: [1, 2, 1] },
    meshes: 1,
    triangles: 12,
    vertices: 24,
    materials: [
      { name: "Hull", type: "MeshStandardMaterial", color: "#ff0000", textures: ["map"] },
    ],
    textures: [{ name: "hull", width: 512, height: 512 }],
    clips: [{ name: "Sail", duration: 2, tracks: 3 }],
    skeletons: [{ bones: ["Mast"] }],
    morphTargets: [{ mesh: "Flag", names: ["wave"] }],
    missingFiles: [],
  },
};

const details = {
  tags: [],
  description: "",
  hasThumbnail: false,
  createdAt: exampleAsset.createdAt,
  modifiedAt: exampleAsset.modifiedAt,
  source: exampleAsset.source,
};
const exampleTexture: TextureAsset = {
  ...details,
  id: "paint",
  type: "texture",
  name: "Paint",
  fileName: "paint.png",
  format: "png",
  size: 99,
  fileHash: "cd".repeat(32),
  texture: { width: 512, height: 256 },
};
const exampleMaterial: MaterialAsset = {
  ...details,
  id: "gold",
  type: "material",
  name: "Gold",
  group: "custom",
  style: blankStyle("standard", { color: "#ffcc00", metalness: 1 }),
};

function createFullProject(): Project {
  const project = createProject("river", "Test film");
  const cube = createPrimitive("cube");
  const group = createGroup();
  cube.transform = {
    position: [1.5, -2, 0.125],
    rotation: [0.1, 0.2, 0.3],
    scale: [1, 2, 3],
  };
  let scene = insertObject(insertObject(project.scene, cube), group);
  scene = moveObjects(scene, [cube.id], group.id, 0);
  scene = insertObject(scene, createModelObject(exampleAsset));
  const style = blankStyle(
    "toon",
    { color: "#3b82f6", bands: 4 },
    { color: createTextureSettings("paint") },
  );
  scene = assignStyle(
    scene,
    { objectId: cube.id, part: "material:0" },
    style,
    "Blue",
    style,
  );
  scene.objects[cube.id] = {
    ...scene.objects[cube.id],
    locked: true,
    metadata: { note: "hero", tags: ["a", 1, null] },
  };
  return {
    ...project,
    scene,
    camera: { view: "top", cameraId: null, position: [1, 2, 3], target: [4, 5, 6] },
    timeline: { ...project.timeline, playbackSpeed: 1.5 },
    assets: [exampleAsset, exampleTexture, exampleMaterial],
  };
}

/** Changes a copy of a valid project and returns the error message. */
// The tests write wrong data on purpose, so the type is open.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function errorAfter(change: (project: any) => void) {
  const project = structuredClone(createFullProject());
  change(project);
  const result = parseProject(project);
  assert.equal(result.ok, false);
  return result.ok ? "" : result.message;
}

test("a project is the same after saving and reading", () => {
  const project = createFullProject();
  const result = parseProjectText(JSON.stringify(project));
  assert.ok(result.ok, result.ok ? "" : result.message);
  assert.deepEqual(result.project, JSON.parse(JSON.stringify(project)));
});

test("both templates are valid", () => {
  for (const template of ["empty", "river"] as const) {
    assert.equal(parseProject(createProject(template, "New")).ok, true);
  }
});

test("files that are not projects are refused", () => {
  for (const content of ["", "{", "null", "[]", "42", '"text"', "{}"]) {
    const result = parseProjectText(content);
    assert.equal(result.ok, false, content);
  }
});

test("newer versions are unsupported, not invalid", () => {
  const project = { ...createFullProject(), schemaVersion: SCHEMA_VERSION + 1 };
  const result = parseProject(project);
  assert.ok(!result.ok && result.reason === "unsupported");
});

test("wrong values are refused with a clear path", () => {
  const objectOf = (project: Project) =>
    Object.values(project.scene.objects).find((item) => item.geometry) as
      Project["scene"]["objects"][string];

  assert.match(errorAfter((p) => (p.schemaVersion = 0)), /schemaVersion/);
  assert.match(errorAfter((p) => (p.name = " ")), /name must be a text/);
  assert.match(errorAfter((p) => (p.createdAt = "soon")), /createdAt/);
  assert.match(errorAfter((p) => (p.scene.film.shots = [])), /shots/);
  assert.match(
    errorAfter((p) => {
      objectOf(p).transform.position = [1, 2] as never;
    }),
    /position must have 3 numbers/,
  );
  assert.match(
    errorAfter((p) => {
      objectOf(p).transform.scale = [1, 0, 1];
    }),
    /scale\[1\] must be between/,
  );
  assert.match(
    errorAfter((p) => {
      objectOf(p).materials = { "leg:1": "x" } as never;
    }),
    /not a part of a model/,
  );
});

test("a broken hierarchy is refused", () => {
  const groupOf = (project: Project) =>
    Object.values(project.scene.objects).find(
      (item) => item.type === "group",
    ) as Project["scene"]["objects"][string];

  assert.match(
    errorAfter((p) => groupOf(p).childIds.push("ghost")),
    /ghost is missing/,
  );
  assert.match(
    errorAfter((p) => p.scene.rootIds.push(p.scene.rootIds[0])),
    /more than once/,
  );
  assert.match(
    errorAfter((p) => {
      p.scene.rootIds = ["skimmer"];
    }),
    /not connected/,
  );
  // A loop that hangs below the top level.
  assert.match(
    errorAfter((p) => {
      const group = groupOf(p);
      const child = p.scene.objects[group.childIds[0]];
      child.childIds = [group.id];
    }),
    /more than once/,
  );
  // A loop that is not connected to the top level.
  assert.match(
    errorAfter((p) => {
      const group = groupOf(p);
      group.parentId = group.childIds[0];
      p.scene.objects[group.childIds[0]].childIds = [group.id];
      p.scene.rootIds = ["skimmer"];
    }),
    /not connected/,
  );
});

test("a file cannot change the JavaScript object prototype", () => {
  const content = JSON.stringify(createFullProject()).replace(
    '"note":"hero"',
    '"__proto__":{"polluted":true}',
  );
  const result = parseProjectText(content);
  assert.equal(result.ok, true);
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  if (result.ok) {
    for (const { metadata } of Object.values(result.project.scene.objects)) {
      assert.equal((metadata as Record<string, unknown>).polluted, undefined);
    }
  }
});

test("wrong asset details are refused", () => {
  assert.match(errorAfter((p) => (p.assets[0].name = "")), /assets\[0\]\.name/);
  assert.match(
    errorAfter((p) => (p.assets[0].category = "robots")),
    /category must be one of/,
  );
  assert.match(errorAfter((p) => (p.assets[0].fileHash = "../x")), /fileHash/);
  assert.match(errorAfter((p) => (p.assets[0].size = -1)), /size/);
  assert.match(
    errorAfter((p) => (p.assets[0].model.bounds.max = [1])),
    /bounds\.max/,
  );
});

test("projects of version 1 still open", () => {
  const project = toVersion4(
    createProject("river", "Old film"),
  ) as never as {
    schemaVersion: number;
    scene: {
      materials?: unknown;
      objects: Record<string, Record<string, unknown>>;
    };
  };
  project.schemaVersion = 1;
  delete project.scene.materials;
  for (const object of Object.values(project.scene.objects)) {
    delete object.animation;
    delete object.materials;
    object.material = null;
  }
  const result = parseProject(project);
  assert.ok(result.ok, result.ok ? "" : result.message);
  assert.equal(result.project.schemaVersion, SCHEMA_VERSION);
  assert.equal(result.project.scene.objects.skimmer.animation, null);
});

test("projects of version 2 keep the look of their shapes", () => {
  const cube = createPrimitive("cube");
  const project = createProject("empty", "Old film");
  project.scene = insertObject(project.scene, cube);
  const version4 = toVersion4(project);
  const { materials: _, ...scene } = version4.scene;
  const { materials: __, ...oldCube } = scene.objects[cube.id];
  const old = {
    ...version4,
    schemaVersion: 2,
    scene: {
      ...scene,
      objects: {
        [cube.id]: {
          ...oldCube,
          material: { color: "#ff0000", roughness: 0.2, metalness: 0.9 },
        },
      },
    },
  };
  const result = parseProject(old);
  assert.ok(result.ok, result.ok ? "" : result.message);
  assert.deepEqual(result.warnings, []);
  const { scene: next } = result.project;
  const material =
    next.materials[next.objects[cube.id].materials["material:0"] ?? ""];
  assert.deepEqual(material.style.values, {
    color: "#ff0000",
    roughness: 0.2,
    metalness: 0.9,
  });
  assert.equal(material.style.base, "original");
  assert.equal(material.shared, false);
});

test("a wrong material does not close the whole project", () => {
  const project = structuredClone(createFullProject());
  const [id] = Object.keys(project.scene.materials);
  project.scene.materials[id].style.values.opacity = 7;
  const result = parseProject(project);
  assert.ok(result.ok);
  assert.equal(result.warnings.length, 2);
  assert.match(result.warnings[0], /opacity must be between 0 and 1/);
  assert.deepEqual(result.project.scene.materials, {});
  for (const object of Object.values(result.project.scene.objects)) {
    assert.deepEqual(object.materials, {});
  }
});

test("migrations run in order and keep the input unchanged", () => {
  const old = { schemaVersion: 1, title: "Old" };
  const steps = {
    1: ({ title, ...rest }: Record<string, unknown>) => ({
      ...rest,
      name: title,
    }),
    2: (project: Record<string, unknown>) => ({
      ...project,
      name: `${String(project.name)}!`,
    }),
  };
  assert.deepEqual(migrateProject(old, steps, 3), {
    schemaVersion: 3,
    name: "Old!",
  });
  assert.deepEqual(old, { schemaVersion: 1, title: "Old" });
  assert.throws(() => migrateProject(old, {}, 2), /No migration/);
});

test("backups are spaced out and limited", () => {
  const minute = 60_000;
  const backup = (savedAt: number, reason: "regular" | "damaged" = "regular") =>
    ({ savedAt, reason });
  assert.equal(planBackup([], 0).shouldAdd, true);
  assert.equal(planBackup([backup(0)], minute).shouldAdd, false);

  const many = [1, 2, 3, 4, 5].map((count) => backup(count * minute));
  const damaged = backup(0, "damaged");
  const plan = planBackup([damaged, ...many], 60 * minute);
  assert.equal(plan.shouldAdd, true);
  assert.deepEqual(plan.remove, [many[0]], "damaged data always stays");
});

test("shots can have different lengths", () => {
  const { shots } = createProject("river", "Shots").scene.film;
  const list = shots.map((shot, index) => ({ ...shot, duration: index + 1 }));
  assert.equal(durationOf(list), 6);
  assert.equal(shotStart(list, 2), 3);
  assert.deepEqual(
    [0, 0.9, 1, 2.9, 3, 6].map((time) => shotIndexAt(list, time)),
    [0, 0, 1, 1, 2, 2],
  );
});
