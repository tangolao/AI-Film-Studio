import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Euler,
  Group,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  mergeGeometries,
  mergeVertices,
} from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Point = [number, number, number];

/** Collects simple shapes and makes one mesh for each color. */
class Builder {
  private parts = new Map<string, BufferGeometry[]>();
  private name: string;

  constructor(name: string) {
    this.name = name;
  }

  add(
    material: string,
    geometry: BufferGeometry,
    at: Point = [0, 0, 0],
    rotation: Point = [0, 0, 0],
    scale: Point = [1, 1, 1],
  ) {
    const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    part.deleteAttribute("uv");
    part.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(new Euler(...rotation)),
        new Vector3(...scale),
      ),
    );
    this.parts.set(material, [...(this.parts.get(material) ?? []), part]);
    return this;
  }

  box(material: string, size: Point, at: Point, rotation?: Point, radius?: number) {
    const round = radius ?? Math.min(0.02, Math.min(...size) * 0.3);
    return this.add(
      material,
      new RoundedBoxGeometry(...size, 2, round),
      at,
      rotation,
    );
  }

  build(): Group {
    const group = new Group();
    group.name = this.name;
    for (const [key, geometries] of this.parts) {
      const [name, color, roughness = "0.8"] = key.split("|");
      const material = new MeshStandardMaterial({
        name,
        color,
        roughness: Number(roughness),
      });
      if (name.includes("glow")) {
        material.emissive = new Color(color);
        material.emissiveIntensity = 0.7;
      }
      const mesh = new Mesh(mergeVertices(mergeGeometries(geometries)), material);
      mesh.name = name;
      group.add(mesh);
    }
    return group;
  }
}

/** Always gives the same numbers, so the files do not change. */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const WOOD = "wood|#b98252|0.7";
const DARK_WOOD = "dark wood|#7c5236|0.7";

export function buildChair() {
  const chair = new Builder("Chair");
  for (const x of [-0.18, 0.18]) {
    chair.add(WOOD, new CylinderGeometry(0.022, 0.016, 0.44, 12), [x, 0.22, 0.17], [-0.06, 0, x * 0.3]);
    chair.add(WOOD, new CylinderGeometry(0.022, 0.016, 0.44, 12), [x, 0.22, -0.17], [0.1, 0, x * 0.3]);
    chair.box(WOOD, [0.035, 0.44, 0.03], [x * 0.95, 0.68, -0.205], [-0.13, 0, 0]);
  }
  chair.box(WOOD, [0.44, 0.035, 0.42], [0, 0.445, 0], undefined, 0.015);
  chair.box("cushion|#d9694f|0.95", [0.39, 0.05, 0.37], [0, 0.483, 0.01], undefined, 0.024);
  chair.box(WOOD, [0.4, 0.13, 0.024], [0, 0.83, -0.226], [-0.13, 0, 0]);
  chair.box(WOOD, [0.36, 0.045, 0.02], [0, 0.66, -0.203], [-0.13, 0, 0]);
  return chair.build();
}

export function buildTable() {
  const table = new Builder("Table");
  table.add(WOOD, new CylinderGeometry(0.62, 0.6, 0.04, 48), [0, 0.73, 0]);
  table.add(DARK_WOOD, new CylinderGeometry(0.45, 0.45, 0.05, 32), [0, 0.69, 0]);
  for (let leg = 0; leg < 4; leg += 1) {
    const angle = Math.PI / 4 + (leg * Math.PI) / 2;
    table.add(
      DARK_WOOD,
      new CylinderGeometry(0.036, 0.022, 0.7, 14),
      [Math.cos(angle) * 0.4, 0.35, Math.sin(angle) * 0.4],
      [-Math.sin(angle) * 0.14, 0, Math.cos(angle) * 0.14],
    );
  }
  return table.build();
}

export function buildSofa() {
  const sofa = new Builder("Sofa");
  const fabric = "fabric|#5f8f8d|0.95";
  const light = "light fabric|#79aaa6|0.95";
  sofa.box(fabric, [1.9, 0.26, 0.82], [0, 0.25, 0], undefined, 0.07);
  sofa.box(fabric, [1.9, 0.56, 0.24], [0, 0.56, -0.32], [-0.1, 0, 0], 0.09);
  for (const x of [-0.87, 0.87]) {
    sofa.box(fabric, [0.24, 0.46, 0.84], [x, 0.38, 0], undefined, 0.09);
  }
  for (const x of [-0.375, 0.375]) {
    sofa.box(light, [0.74, 0.17, 0.62], [x, 0.44, 0.07], undefined, 0.06);
    sofa.box(light, [0.7, 0.38, 0.16], [x, 0.68, -0.17], [-0.18, 0, 0], 0.065);
  }
  sofa.box("pillow|#e9b44c|0.95", [0.36, 0.34, 0.13], [-0.56, 0.68, 0.02], [-0.3, 0.35, 0.1], 0.06);
  for (const x of [-0.8, 0.8])
    for (const z of [-0.3, 0.3])
      sofa.add(DARK_WOOD, new CylinderGeometry(0.03, 0.02, 0.13, 12), [x, 0.065, z]);
  return sofa.build();
}

export function buildBookshelf() {
  const shelf = new Builder("Bookshelf");
  for (const x of [-0.46, 0.46]) shelf.box(WOOD, [0.035, 1.7, 0.3], [x, 0.85, 0]);
  shelf.box(DARK_WOOD, [0.9, 1.66, 0.015], [0, 0.85, -0.14]);
  const heights = [0.06, 0.47, 0.88, 1.29, 1.68];
  for (const y of heights) shelf.box(WOOD, [0.92, 0.03, 0.29], [0, y, 0]);

  const random = createRandom(7);
  const covers = ["#c9543f", "#e2a63d", "#3f7d86", "#54734a", "#ece1cc", "#4c4a78"];
  for (const y of heights.slice(0, 4)) {
    let x = -0.43;
    const end = 0.05 + random() * 0.36;
    while (x < end) {
      const width = 0.026 + random() * 0.028;
      const height = 0.21 + random() * 0.12;
      const color = covers[Math.floor(random() * covers.length)];
      shelf.box(`book ${color}|${color}|0.85`, [width, height, 0.19 + random() * 0.04], [x + width / 2, y + 0.015 + height / 2, 0]);
      x += width + 0.002;
    }
  }
  shelf.add("pot|#d9694f|0.9", new CylinderGeometry(0.06, 0.045, 0.1, 20), [0.32, 1.745, 0]);
  for (let leaf = 0; leaf < 9; leaf += 1) {
    const angle = leaf * 2.4;
    shelf.add("leaves|#5c8f4f|0.85", new SphereGeometry(1, 10, 6), [0.32 + Math.cos(angle) * 0.05, 1.86 + (leaf % 3) * 0.025, Math.sin(angle) * 0.05], [Math.sin(angle) * 0.7, 0, -Math.cos(angle) * 0.7], [0.022, 0.085, 0.022]);
  }
  return shelf.build();
}

export function buildLamp() {
  const lamp = new Builder("Floor lamp");
  const metal = "metal|#3b3a3d|0.45";
  lamp.add(metal, new CylinderGeometry(0.15, 0.16, 0.025, 32), [0, 0.0125, 0]);
  lamp.add(metal, new CylinderGeometry(0.012, 0.012, 1.35, 12), [0, 0.69, 0]);
  lamp.add("shade glow|#ffd9a0|0.9", new CylinderGeometry(0.13, 0.21, 0.26, 32, 1), [0, 1.42, 0]);
  return lamp.build();
}

/** A round, slightly uneven crown. */
function leafBall(radius: number, random: () => number) {
  const ball = mergeVertices(new IcosahedronGeometry(1, 3).deleteAttribute("uv").deleteAttribute("normal"));
  const place = ball.getAttribute("position");
  const shift = random() * 10;
  for (let index = 0; index < place.count; index += 1) {
    const point = new Vector3().fromBufferAttribute(place, index);
    const bump =
      Math.sin(point.x * 5 + shift) * Math.sin(point.y * 5 + shift) * Math.sin(point.z * 5) * 0.09 +
      Math.sin(point.x * 11 + shift) * Math.cos(point.z * 11) * 0.03;
    point.multiplyScalar(radius * (1 + bump));
    place.setXYZ(index, point.x, point.y, point.z);
  }
  ball.computeVertexNormals();
  return ball;
}

const BARK = "bark|#8a6244|0.95";
const LEAVES = ["leaves dark|#5a8a45|0.9", "leaves|#6fa352|0.9", "leaves light|#8cbb63|0.9"];

function addTree(builder: Builder, [x, y, z]: Point, size: number, random: () => number) {
  const s = size;
  builder.add(BARK, new CylinderGeometry(0.1 * s, 0.17 * s, 1.35 * s, 14), [x, y + 0.67 * s, z]);
  builder.add(BARK, new CylinderGeometry(0.045 * s, 0.07 * s, 0.7 * s, 10), [x + 0.22 * s, y + 1.25 * s, z], [0, 0, -0.7]);
  const crown: [Point, number][] = [
    [[0, 2.1, 0], 0.78],
    [[0.55, 1.75, 0.15], 0.55],
    [[-0.55, 1.8, 0.1], 0.58],
    [[0.05, 1.7, 0.5], 0.52],
    [[-0.05, 1.75, -0.5], 0.55],
    [[0.2, 2.65, 0.05], 0.48],
  ];
  crown.forEach(([place, radius], index) => {
    builder.add(
      LEAVES[(index + 1) % 3],
      leafBall(radius * s, random),
      [x + place[0] * s, y + place[1] * s, z + place[2] * s],
    );
  });
}

function addPine(builder: Builder, [x, y, z]: Point, size: number) {
  builder.add(BARK, new CylinderGeometry(0.07 * size, 0.13 * size, 0.7 * size, 12), [x, y + 0.35 * size, z]);
  for (let level = 0; level < 4; level += 1) {
    const radius = (0.82 - level * 0.17) * size;
    // A dark layer below each light one gives the tree depth.
    builder.add(level % 2 ? "needles light|#4f8763|0.9" : "needles|#3d7355|0.9", new CylinderGeometry(0.06 * size, radius, 0.85 * size, 18, 3), [x, y + (0.95 + level * 0.52) * size, z], [0, level, 0]);
  }
}

export function buildTree() {
  const tree = new Builder("Tree");
  addTree(tree, [0, 0, 0], 1.1, createRandom(3));
  return tree.build();
}

export function buildPine() {
  const pine = new Builder("Pine tree");
  addPine(pine, [0, 0, 0], 1.15);
  return pine.build();
}

export function buildLivingRoom() {
  const room = new Builder("Living room");
  const wall = "wall|#f0dcc0|0.95";
  const trim = "trim|#fffaf1|0.8";
  const [width, depth, height] = [6, 5, 2.8];
  const back = -depth / 2;

  // Floor boards
  for (let board = 0; board < 12; board += 1) {
    const color = ["floor|#c08e5f|0.65", "floor dark|#b48255|0.65", "floor light|#c9996b|0.65"][(board * 2 + (board >> 1)) % 3];
    room.add(color, new BoxGeometry(width / 12 - 0.006, 0.06, depth), [-width / 2 + (board + 0.5) * (width / 12), -0.03, 0]);
  }
  // The back wall leaves a hole for the window.
  const [windowX, windowY, windowWidth, windowHeight] = [-0.9, 1.55, 1.7, 1.25];
  const left = windowX - windowWidth / 2;
  const right = windowX + windowWidth / 2;
  const block = (from: number, to: number, low: number, high: number) =>
    room.add(wall, new BoxGeometry(to - from, high - low, 0.12), [(from + to) / 2, (low + high) / 2, back - 0.06]);
  block(-width / 2, left, 0, height);
  block(right, width / 2, 0, height);
  block(left, right, 0, windowY - windowHeight / 2);
  block(left, right, windowY + windowHeight / 2, height);
  room.add("side wall|#8fb3a8|0.95", new BoxGeometry(0.12, height, depth + 0.12), [-width / 2 - 0.06, height / 2, -0.06]);

  // Window
  const frame = 0.07;
  for (const y of [windowY - windowHeight / 2, windowY, windowY + windowHeight / 2])
    room.box(trim, [windowWidth + frame, frame, 0.16], [windowX, y, back - 0.03]);
  for (const x of [left, windowX, right])
    room.box(trim, [frame, windowHeight + frame, 0.16], [x, windowY, back - 0.03]);
  room.box(trim, [windowWidth + 0.24, 0.05, 0.26], [windowX, windowY - windowHeight / 2 - 0.05, back + 0.06]);
  room.add("sky glow|#a9d8ee|1", new PlaneGeometry(windowWidth, windowHeight), [windowX, windowY, back - 0.1]);
  for (const side of [-1, 1])
    for (let fold = 0; fold < 5; fold += 1)
      room.add("curtain|#e58e6d|0.95", new CylinderGeometry(0.055, 0.06, 1.95, 12), [windowX + side * (windowWidth / 2 + 0.06 + fold * 0.075), 1.4, back + 0.09]);
  room.add(DARK_WOOD, new CylinderGeometry(0.018, 0.018, windowWidth + 1.1, 12), [windowX, 2.4, back + 0.09], [0, 0, Math.PI / 2]);

  // Door
  room.box(DARK_WOOD, [0.9, 2.05, 0.05], [1.9, 1.025, back + 0.02]);
  room.box(WOOD, [0.62, 0.75, 0.03], [1.9, 1.5, back + 0.045]);
  room.box(WOOD, [0.62, 0.65, 0.03], [1.9, 0.58, back + 0.045]);
  room.box(trim, [1.08, 0.09, 0.08], [1.9, 2.1, back + 0.03]);
  for (const x of [1.41, 2.39]) room.box(trim, [0.09, 2.1, 0.08], [x, 1.05, back + 0.03]);
  room.add("knob|#d9a441|0.35", new SphereGeometry(0.035, 16, 12), [1.55, 1.02, back + 0.085]);

  // Skirting
  room.box(trim, [4.4, 0.12, 0.03], [-0.8, 0.06, back + 0.015]);
  room.box(trim, [0.6, 0.12, 0.03], [2.7, 0.06, back + 0.015]);
  room.box(trim, [0.03, 0.12, depth], [-width / 2 + 0.015, 0.06, 0]);

  // Rug and pictures
  room.add("rug|#d7674d|1", new CylinderGeometry(1.35, 1.35, 0.02, 56), [-0.2, 0.01, 0.2]);
  room.add("rug middle|#f2d6a7|1", new CylinderGeometry(1.1, 1.1, 0.02, 56), [-0.2, 0.014, 0.2]);
  room.add("rug center|#3f7d86|1", new CylinderGeometry(0.7, 0.7, 0.02, 56), [-0.2, 0.018, 0.2]);
  const pictures: [number, number, number, string][] = [
    [-0.9, 0.7, 0.9, "#e2a63d"],
    [0.25, 0.55, 0.7, "#3f7d86"],
  ];
  for (const [z, w, h, color] of pictures) {
    room.box(DARK_WOOD, [0.04, h, w], [-width / 2 + 0.02, 1.65, z]);
    room.box(trim, [0.02, h - 0.1, w - 0.1], [-width / 2 + 0.04, 1.65, z], undefined, 0.002);
    room.add(`picture ${color}|${color}|0.9`, new CylinderGeometry(w * 0.27, w * 0.27, 0.01, 32), [-width / 2 + 0.053, 1.62, z], [0, 0, Math.PI / 2]);
  }
  return room.build();
}

export function buildGarden() {
  const garden = new Builder("Garden");
  const random = createRandom(11);
  const RADIUS = 12;

  /** Flat in the middle for characters, with soft hills around it. */
  function ground(x: number, z: number) {
    const distance = Math.hypot(x, z);
    const rise = Math.max(0, (distance - 5.5) / 6.5);
    return rise * rise * (0.9 + 0.5 * Math.sin(x * 0.5) * Math.cos(z * 0.45));
  }

  const plane = new PlaneGeometry(2, 2, 64, 64).toNonIndexed();
  const place = plane.getAttribute("position");
  for (let index = 0; index < place.count; index += 1) {
    // Bend the square into a round shape.
    const u = place.getX(index);
    const v = place.getY(index);
    const x = u * Math.sqrt(1 - (v * v) / 2) * RADIUS;
    const z = -v * Math.sqrt(1 - (u * u) / 2) * RADIUS;
    place.setXYZ(index, x, ground(x, z), z);
  }
  plane.deleteAttribute("normal");
  plane.deleteAttribute("uv");
  const smooth = mergeVertices(plane, 0.001);
  smooth.computeVertexNormals();
  garden.add("grass|#86b35a|1", smooth);
  garden.add("earth|#8d6a49|1", new CylinderGeometry(RADIUS, RADIUS * 0.93, 1.1, 72, 1, true), [0, -0.55, 0]);

  // Stepping stones
  for (let stone = 0; stone < 12; stone += 1) {
    const z = 6.4 - stone * 0.85;
    const x = Math.sin(z * 0.55) * 0.9;
    garden.add("path|#d8cbb2|0.95", new CylinderGeometry(0.34 + random() * 0.08, 0.38, 0.07, 9), [x, ground(x, z) + 0.02, z], [0, random() * 3, 0], [1.15, 1, 0.85]);
  }

  // Trees stay at the back and the sides, so the view from the front is open.
  const trees: [number, number, number][] = [
    [-5.6, -5.4, 1.35],
    [-8.4, -1.2, 1.15],
    [4.9, -6.3, 1.45],
    [8.1, -2.6, 1.2],
    [-8, 4.2, 1],
  ];
  for (const [x, z, size] of trees) addTree(garden, [x, ground(x, z) - 0.05, z], size, random);
  const pines: [number, number, number][] = [
    [-1.6, -9.2, 1.7],
    [1.2, -10, 1.4],
    [-4, -9, 1.35],
    [8.8, 2.6, 1.3],
    [-10, 1.8, 1.2],
  ];
  for (const [x, z, size] of pines) addPine(garden, [x, ground(x, z) - 0.05, z], size);

  // Bushes, stones, and flowers
  for (const [x, z, size] of [[-3.8, -4.4, 0.55], [-4.7, -3.9, 0.4], [3.1, -5, 0.5], [6.4, 0.6, 0.55], [-6.4, 1.9, 0.5]])
    garden.add(LEAVES[0], leafBall(size, random), [x, ground(x, z) + size * 0.45, z], [0, 0, 0], [1.2, 0.85, 1]);
  for (const [x, z, size] of [[4.1, -2.4, 0.42], [4.7, -2, 0.25], [-4.9, 0.2, 0.32], [2.6, 4.8, 0.24]])
    garden.add("stone|#a5a49c|0.95", leafBall(size, random), [x, ground(x, z) + size * 0.3, z], [0.3, x, 0], [1.2, 0.75, 1]);
  const petals = ["flower red|#dc5b4a|0.9", "flower yellow|#f0c14b|0.9", "flower white|#fff6e6|0.9"];
  for (let flower = 0; flower < 46; flower += 1) {
    const angle = random() * Math.PI * 2;
    const distance = 3 + random() * 4.5;
    const [x, z] = [Math.cos(angle) * distance, Math.sin(angle) * distance];
    if (Math.abs(x - Math.sin(z * 0.55) * 0.9) < 0.8) continue;
    const y = ground(x, z);
    garden.add("stem|#5a8a45|0.9", new CylinderGeometry(0.008, 0.008, 0.16, 5), [x, y + 0.08, z]);
    garden.add(petals[flower % 3], new SphereGeometry(0.045, 8, 6), [x, y + 0.17, z], [0, 0, 0], [1, 0.6, 1]);
  }

  // Fence at the back
  let last: Vector3 | null = null;
  for (let post = 0; post <= 16; post += 1) {
    const angle = Math.PI * (1.12 + (0.76 * post) / 16);
    const [x, z] = [Math.cos(angle) * 7.4, Math.sin(angle) * 7.4];
    const top = new Vector3(x, ground(x, z), z);
    garden.box("fence|#f6ecd9|0.9", [0.12, 0.9, 0.05], [x, top.y + 0.42, z], [0, -angle + Math.PI / 2, 0]);
    if (last) {
      const middle = last.clone().add(top).multiplyScalar(0.5);
      const step = top.clone().sub(last);
      const turn = -Math.atan2(step.z, step.x);
      const tilt = Math.asin(step.y / step.length());
      for (const height of [0.3, 0.6])
        garden.box("fence|#f6ecd9|0.9", [step.length(), 0.07, 0.03], [middle.x, middle.y + height, middle.z], [0, turn, tilt]);
    }
    last = top;
  }
  return garden.build();
}
