import assert from "node:assert/strict";
import { test } from "node:test";
import type { Matrix4 } from "three";
import {
  createGroup,
  createPrimitive,
  createRiverRunScene,
} from "../src/scene/factory";
import {
  canSetParent,
  isLocked,
  isVisible,
  topLevelOf,
  visibleRows,
} from "../src/scene/hierarchy";
import { worldMatrix } from "../src/scene/matrices";
import {
  duplicateObjects,
  groupObjects,
  insertObject,
  moveObjects,
  patchObject,
  removeObjects,
} from "../src/scene/operations";
import { assertValidTree } from "./support/helpers";

const TIME = 2.3;

function assertSameMatrix(a: Matrix4, b: Matrix4) {
  a.elements.forEach((value, index) =>
    assert.ok(Math.abs(value - b.elements[index]) < 1e-6),
  );
}

/** The demo scene with two cubes and a turned group with scale 2. */
function createScene() {
  const cube = createPrimitive("cube");
  const other = createPrimitive("cube");
  const group = createGroup();
  cube.transform = {
    position: [1, 2, 3],
    rotation: [0.2, 0.4, 0.1],
    scale: [1, 1, 1],
  };
  group.transform = {
    position: [-2, 1, 0],
    rotation: [0, 1, 0.3],
    scale: [2, 2, 2],
  };
  let scene = createRiverRunScene();
  for (const object of [cube, other, group]) {
    scene = insertObject(scene, object);
  }
  return { scene, cube: cube.id, other: other.id, group: group.id };
}

test("new objects get unique IDs and names", () => {
  const { scene, cube, other } = createScene();
  assert.notEqual(cube, other);
  assert.equal(scene.objects[cube].name, "Cube");
  assert.equal(scene.objects[other].name, "Cube 2");
  assertValidTree(scene);
});

test("a new parent does not move an object in the world", () => {
  const { scene, cube, group } = createScene();
  const place = worldMatrix(scene, cube, TIME);
  for (const parent of [group, "skimmer"]) {
    const inside = moveObjects(scene, [cube], parent, TIME);
    assert.equal(inside.objects[cube].parentId, parent);
    assertValidTree(inside);
    assertSameMatrix(worldMatrix(inside, cube, TIME), place);

    const outside = moveObjects(inside, [cube], null, TIME);
    assertValidTree(outside);
    assertSameMatrix(worldMatrix(outside, cube, TIME), place);
  }
});

test("an object cannot go into itself or into its children", () => {
  const { scene, cube, group } = createScene();
  const nested = moveObjects(scene, [cube], group, TIME);
  assert.equal(canSetParent(nested, group, group), false);
  assert.equal(canSetParent(nested, group, cube), false);
  assert.equal(moveObjects(nested, [group], cube, TIME), nested);
});

test("objects can change their order", () => {
  const { scene, cube, other, group } = createScene();
  const moved = moveObjects(scene, [group], null, TIME, cube);
  assert.deepEqual(moved.rootIds, ["skimmer", group, cube, other]);
});

test("groups, copies, and deletion include the children", () => {
  const { scene, cube, other } = createScene();
  const grouped = groupObjects(scene, [cube, other], TIME);
  const groupId = grouped.groupId as string;
  assert.deepEqual(grouped.data.objects[groupId].childIds, [cube, other]);
  assertSameMatrix(
    worldMatrix(grouped.data, cube, TIME),
    worldMatrix(scene, cube, TIME),
  );

  // The cube is inside the group, so it must not be copied twice.
  const copied = duplicateObjects(grouped.data, [groupId, cube]);
  assert.equal(copied.newIds.length, 1);
  assert.equal(Object.keys(copied.data.objects).length, 8);
  assertValidTree(copied.data);

  const removed = removeObjects(copied.data, [groupId]);
  assert.equal(Object.keys(removed.objects).length, 5);
  assertValidTree(removed);
});

test("operations never change the old scene", () => {
  const { scene, cube, group } = createScene();
  const before = JSON.stringify(scene);
  moveObjects(scene, [cube], group, TIME);
  duplicateObjects(scene, [cube]);
  removeObjects(scene, [cube]);
  groupObjects(scene, [cube], TIME);
  assert.equal(JSON.stringify(scene), before);
});

test("children take over hidden and locked states", () => {
  const { scene, cube, group } = createScene();
  const nested = patchObject(moveObjects(scene, [cube], group, TIME), group, {
    visible: false,
    locked: true,
  });
  assert.equal(isVisible(nested, cube), false);
  assert.equal(isLocked(nested, cube), true);
  assert.deepEqual(topLevelOf(nested, [cube, group]), [group]);
});

test("a search shows closed parents of a match", () => {
  const { scene, cube, group } = createScene();
  const nested = moveObjects(scene, [cube], group, TIME);
  const names = (search: string) =>
    visibleRows(nested, [group], search).map((row) => row.object.name);
  assert.deepEqual(names(""), ["Skimmer", "Cube 2", "Group"]);
  assert.deepEqual(names("cube"), ["Cube 2", "Group", "Cube"]);
});
