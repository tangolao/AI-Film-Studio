import { BufferAttribute, BufferGeometry, Color, Vector3 } from "three";

/*
 * Builds one smooth mesh from simple round parts. The parts melt together like
 * clay. Each part belongs to a bone, so the mesh bends smoothly at the joints.
 */

type Point = [number, number, number];

export type Part = {
  bone: string;
  color: string;
  /** How far the part melts into the parts before it. */
  blend?: number;
} & (
  | { center: Point; radius: Point }
  | { from: Point; to: Point; startRadius: number; endRadius: number }
);

function distanceTo(part: Part, [x, y, z]: Point) {
  if ("center" in part) {
    const [cx, cy, cz] = part.center;
    const [rx, ry, rz] = part.radius;
    const [px, py, pz] = [x - cx, y - cy, z - cz];
    const outer = Math.hypot(px / rx, py / ry, pz / rz);
    const inner = Math.hypot(px / rx ** 2, py / ry ** 2, pz / rz ** 2);
    return inner === 0 ? -Math.min(rx, ry, rz) : (outer * (outer - 1)) / inner;
  }
  const { from, to, startRadius, endRadius } = part;
  const axis = to.map((value, index) => value - from[index]);
  const local = [x - from[0], y - from[1], z - from[2]];
  const length = axis.reduce((sum, value) => sum + value * value, 0);
  const dot = axis.reduce((sum, value, index) => sum + value * local[index], 0);
  const place = Math.min(1, Math.max(0, dot / length));
  return (
    Math.hypot(...local.map((value, index) => value - axis[index] * place)) -
    (startRadius + (endRadius - startRadius) * place)
  );
}

function smoothMin(a: number, b: number, blend: number) {
  if (blend <= 0) return Math.min(a, b);
  const h = Math.max(0, blend - Math.abs(a - b)) / blend;
  return Math.min(a, b) - (h * h * blend) / 4;
}

export function buildBlob(
  parts: Part[],
  bones: string[],
  cell: number,
  softness: number,
) {
  const field = (point: Point) =>
    parts.reduce(
      (value, part) =>
        smoothMin(value, distanceTo(part, point), part.blend ?? softness),
      Infinity,
    );

  // The space around all parts.
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = min.clone().negate();
  for (const part of parts) {
    const spheres: [Point, number][] =
      "center" in part
        ? [[part.center, Math.max(...part.radius)]]
        : [
            [part.from, part.startRadius],
            [part.to, part.endRadius],
          ];
    for (const [center, radius] of spheres) {
      min.min(new Vector3(...center).subScalar(radius + cell * 2));
      max.max(new Vector3(...center).addScalar(radius + cell * 2));
    }
  }
  const size = max.clone().sub(min).divideScalar(cell).ceil();
  const [nx, ny, nz] = [size.x + 1, size.y + 1, size.z + 1];
  const at = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  const place = (x: number, y: number, z: number): Point => [
    min.x + x * cell,
    min.y + y * cell,
    min.z + z * cell,
  ];

  const values = new Float32Array(nx * ny * nz);
  for (let z = 0; z < nz; z += 1)
    for (let y = 0; y < ny; y += 1)
      for (let x = 0; x < nx; x += 1)
        values[at(x, y, z)] = field(place(x, y, z));

  // Surface nets: one vertex in each cell that the surface crosses.
  const vertexOf = new Map<number, number>();
  const points: Point[] = [];
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(
    (bit) => [bit & 1, (bit >> 1) & 1, (bit >> 2) & 1] as Point,
  );
  const edges = corners.flatMap((a, first) =>
    corners.flatMap((b, second) => {
      const steps = a.filter((value, axis) => value !== b[axis]).length;
      return second > first && steps === 1 ? [[a, b]] : [];
    }),
  );
  for (let z = 0; z < nz - 1; z += 1)
    for (let y = 0; y < ny - 1; y += 1)
      for (let x = 0; x < nx - 1; x += 1) {
        const sum = new Vector3();
        let count = 0;
        for (const [a, b] of edges) {
          const va = values[at(x + a[0], y + a[1], z + a[2])];
          const vb = values[at(x + b[0], y + b[1], z + b[2])];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          sum.add(new Vector3(...a).lerp(new Vector3(...b), t));
          count += 1;
        }
        if (count === 0) continue;
        sum.divideScalar(count);
        vertexOf.set(at(x, y, z), points.length);
        points.push(place(x + sum.x, y + sum.y, z + sum.z));
      }

  const index: number[] = [];
  function quad(cells: number[], flip: boolean) {
    const [a, b, c, d] = cells.map((item) => vertexOf.get(item) as number);
    if (flip) index.push(a, c, b, a, d, c);
    else index.push(a, b, c, a, c, d);
  }
  for (let z = 1; z < nz - 1; z += 1)
    for (let y = 1; y < ny - 1; y += 1)
      for (let x = 1; x < nx - 1; x += 1) {
        const inside = values[at(x, y, z)] < 0;
        if (inside !== values[at(x + 1, y, z)] < 0)
          quad(
            [at(x, y - 1, z - 1), at(x, y, z - 1), at(x, y, z), at(x, y - 1, z)],
            !inside,
          );
        if (inside !== values[at(x, y + 1, z)] < 0)
          quad(
            [at(x - 1, y, z - 1), at(x - 1, y, z), at(x, y, z), at(x, y, z - 1)],
            !inside,
          );
        if (inside !== values[at(x, y, z + 1)] < 0)
          quad(
            [at(x - 1, y - 1, z), at(x, y - 1, z), at(x, y, z), at(x - 1, y, z)],
            !inside,
          );
      }

  const positions = new Float32Array(points.length * 3);
  const normals = new Float32Array(points.length * 3);
  const colors = new Uint8Array(points.length * 4);
  const joints = new Uint16Array(points.length * 4);
  const weights = new Float32Array(points.length * 4);
  const step = cell * 0.5;

  points.forEach((start, vertex) => {
    let point = start;
    const normal = new Vector3();
    // Move the vertex exactly onto the surface.
    for (let round = 0; round < 3; round += 1) {
      const [x, y, z] = point;
      normal.set(
        field([x + step, y, z]) - field([x - step, y, z]),
        field([x, y + step, z]) - field([x, y - step, z]),
        field([x, y, z + step]) - field([x, y, z - step]),
      );
      normal.normalize();
      const distance = field(point);
      if (round < 2)
        point = [
          x - normal.x * distance * 0.8,
          y - normal.y * distance * 0.8,
          z - normal.z * distance * 0.8,
        ];
    }
    positions.set(point, vertex * 3);
    normals.set(normal.toArray(), vertex * 3);

    const distances = parts.map((part) => distanceTo(part, point));
    const nearest = Math.min(...distances);
    const color = new Color(0, 0, 0);
    let colorTotal = 0;
    const byBone = new Map<string, number>();
    distances.forEach((distance, item) => {
      const { color: name, bone } = parts[item];
      const shade = Math.exp(-(distance - nearest) / (cell * 0.3));
      const partColor = new Color(name);
      color.r += partColor.r * shade;
      color.g += partColor.g * shade;
      color.b += partColor.b * shade;
      colorTotal += shade;
      const pull = Math.exp(-(distance - nearest) / (softness * 0.55));
      byBone.set(bone, (byBone.get(bone) ?? 0) + pull);
    });
    color.multiplyScalar(1 / colorTotal);
    colors.set(
      [color.r, color.g, color.b, 1].map((value) => Math.round(value * 255)),
      vertex * 4,
    );

    const strongest = [...byBone].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = strongest.reduce((sum, [, weight]) => sum + weight, 0);
    strongest.forEach(([bone, weight], slot) => {
      joints[vertex * 4 + slot] = bones.indexOf(bone);
      weights[vertex * 4 + slot] = weight / total;
    });
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 4, true));
  geometry.setAttribute("skinIndex", new BufferAttribute(joints, 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(weights, 4));
  geometry.setIndex(index);
  return geometry;
}
