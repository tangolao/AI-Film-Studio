import { writeFileSync } from "node:fs";
import { Color } from "three";
import { writePng } from "./textures/png";

/*
 * Makes the starter textures in public/textures/starter. All patterns are
 * calculated here and repeat without a visible border. Run it with:
 * npm run starter
 */

const SIZE = 512;

function random(x: number, y: number, seed: number) {
  let value = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed * 69069;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Soft noise that repeats after a whole number of cells. */
function noise(u: number, v: number, cellsX: number, cellsY: number, seed: number) {
  const x = u * cellsX;
  const y = v * cellsY;
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const at = (dx: number, dy: number) =>
    random(
      (((x0 + dx) % cellsX) + cellsX) % cellsX,
      (((y0 + dy) % cellsY) + cellsY) % cellsY,
      seed,
    );
  const tx = smooth(0, 1, x - x0);
  const ty = smooth(0, 1, y - y0);
  return mix(mix(at(0, 0), at(1, 0), tx), mix(at(0, 1), at(1, 1), tx), ty);
}

function layers(u: number, v: number, cells: number, count: number, seed: number) {
  let sum = 0;
  let total = 0;
  for (let layer = 0; layer < count; layer += 1) {
    const size = 0.5 ** layer;
    sum += noise(u, v, cells * 2 ** layer, cells * 2 ** layer, seed + layer) * size;
    total += size;
  }
  return sum / total;
}

/** The distance to the nearest and the second nearest point, for stones. */
function cells(u: number, v: number, count: number, seed: number) {
  const x = u * count;
  const y = v * count;
  let [first, second, id] = [9, 9, 0];
  for (let dy = -1; dy <= 1; dy += 1)
    for (let dx = -1; dx <= 1; dx += 1) {
      const [cx, cy] = [Math.floor(x) + dx, Math.floor(y) + dy];
      const [wx, wy] = [(cx + count) % count, (cy + count) % count];
      const distance = Math.hypot(
        cx + 0.15 + random(wx, wy, seed) * 0.7 - x,
        cy + 0.15 + random(wx, wy, seed + 1) * 0.7 - y,
      );
      if (distance < first) {
        [second, first] = [first, distance];
        id = random(wx, wy, seed + 2);
      } else second = Math.min(second, distance);
    }
  return { edge: second - first, id };
}

type Height = (u: number, v: number) => number;

const PLANKS = 4;
const wood: Height = (u, v) => {
  const plank = Math.floor(u * PLANKS);
  const inside = u * PLANKS - plank;
  const bend = noise(u, v, 8, 3, plank + 20) * 0.35;
  const rings = Math.sin((inside * 4 + bend * 6 + plank) * Math.PI * 2) * 0.5 + 0.5;
  const fibers = noise(u, v, 128, 6, 3);
  const gap = smooth(0, 0.035, Math.min(inside, 1 - inside));
  return clamp((0.45 + rings * 0.25 + fibers * 0.3) * gap);
};
const stone: Height = (u, v) => {
  const { edge } = cells(u, v, 5, 4);
  return clamp(
    smooth(0.02, 0.16, edge) * (0.72 + layers(u, v, 8, 4, 9) * 0.28),
  );
};
const sand: Height = (u, v) => {
  const wave = Math.sin((v * 7 + noise(u, v, 4, 4, 2) * 1.2) * Math.PI * 2);
  return clamp(0.4 + wave * 0.17 + layers(u, v, 64, 2, 5) * 0.35);
};
const grass: Height = (u, v) =>
  clamp(noise(u, v, 90, 22, 6) * 0.55 + noise(u, v, 60, 30, 7) * 0.25 + layers(u, v, 6, 2, 8) * 0.25);
const soil: Height = (u, v) =>
  clamp(layers(u, v, 10, 5, 12) * 0.8 + smooth(0.05, 0.3, cells(u, v, 14, 13).edge) * 0.25);
const plaster: Height = (u, v) => clamp(0.3 + layers(u, v, 14, 4, 15) * 0.5);
const leather: Height = (u, v) => {
  const { edge, id } = cells(u, v, 26, 17);
  return clamp(smooth(0, 0.28, edge) * (0.75 + id * 0.25));
};
const THREADS = 32;
const fabric: Height = (u, v) => {
  const [x, y] = [u * THREADS, v * THREADS];
  const isAcross = (Math.floor(x) + Math.floor(y)) % 2 === 0;
  const along = isAcross ? x % 1 : y % 1;
  const over = isAcross ? y % 1 : x % 1;
  return clamp(
    Math.sin(along * Math.PI) ** 0.5 * 0.3 +
      Math.sin(over * Math.PI) ** 0.7 * 0.55 +
      noise(u, v, 128, 128, 19) * 0.12,
  );
};
const fur: Height = (u, v) =>
  clamp(noise(u, v, 96, 10, 23) * 0.6 + noise(u, v, 48, 6, 24) * 0.4);
const water: Height = (u, v) => {
  const a = Math.abs(layers(u, v, 4, 3, 26) - 0.5) * 2;
  const b = Math.abs(layers(u, v, 6, 3, 30) - 0.5) * 2;
  return clamp(1 - Math.min(a, b) * 2.2);
};

/** Blends colors by the height, from low to high. */
function paint(height: Height, colors: string[], spread: Height = () => 0): (u: number, v: number) => number[] {
  const steps = colors.map((item) => {
    const color = new Color(item);
    // Mix in the same space that the image is saved in.
    return color.convertLinearToSRGB().toArray();
  });
  return (u, v) => {
    const place = clamp(height(u, v) + spread(u, v)) * (steps.length - 1);
    const index = Math.min(steps.length - 2, Math.floor(place));
    return steps[index].map((value, channel) =>
      mix(value, steps[index + 1][channel], place - index),
    );
  };
}

const plankTone: Height = (u) => (random(Math.floor(u * PLANKS), 1, 31) - 0.5) * 0.25;
const stoneTone: Height = (u, v) => (cells(u, v, 5, 4).id - 0.5) * 0.3;

const heights: Record<string, Height> = { wood, stone, sand, grass, soil, plaster, leather, fabric, fur, water };
const colors: Record<string, ReturnType<typeof paint>> = {
  wood: paint(wood, ["#5d3a22", "#9a6638", "#c58e55", "#d9a86c"], plankTone),
  stone: paint(stone, ["#4c4a47", "#807d78", "#a19d96", "#bdb8ae"], stoneTone),
  grass: paint(grass, ["#35591f", "#548433", "#79a844", "#a3c65f"]),
  soil: paint(soil, ["#33221a", "#5c3f2c", "#7d5a3f", "#977254"]),
};

function save(name: string, channels: 1 | 3, read: (u: number, v: number) => number[]) {
  const pixels = new Uint8Array(SIZE * SIZE * channels);
  for (let y = 0; y < SIZE; y += 1)
    for (let x = 0; x < SIZE; x += 1) {
      const values = read(x / SIZE, y / SIZE);
      // Fewer steps make the file much smaller, and nobody can see them.
      for (let channel = 0; channel < channels; channel += 1)
        pixels[(y * SIZE + x) * channels + channel] =
          Math.round(clamp(values[channel]) * 51) * 5;
    }
  const file = new URL(`../public/textures/starter/${name}.png`, import.meta.url);
  const data = writePng(SIZE, channels, pixels);
  writeFileSync(file, data);
  console.log(`${name}.png  ${Math.round(data.length / 1024)} KB`);
}

for (const [name, height] of Object.entries(heights)) {
  save(`${name}-height`, 1, (u, v) => [height(u, v)]);
}
for (const [name, read] of Object.entries(colors)) save(`${name}-color`, 3, read);
