import { BufferAttribute, BufferGeometry, Vector3 } from "three";

/*
 * Builds one smooth surface from simple round parts. The parts melt together
 * like clay. Each part belongs to a bone, so the surface bends smoothly at the
 * joints. The surface is then cut into one mesh for each color, so every color
 * can get its own material.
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

/** The main direction of a triangle: 0 is the side, 1 the top, 2 the front. */
function facing(normals: number[][]) {
  const sums = [0, 1, 2].map((axis) =>
    Math.abs(normals.reduce((sum, normal) => sum + normal[axis], 0)),
  );
  return sums.indexOf(Math.max(...sums));
}

/** Places a texture straight onto the surface from one direction. */
function project([x, y, z]: Point, direction: number, size: number) {
  const [u, v] = direction === 0 ? [z, -y] : direction === 1 ? [x, z] : [x, -y];
  return [u / size, v / size];
}

export function buildBlob(
  parts: Part[],
  bones: string[],
  cell: number,
  softness: number,
  /** How many meters one texture covers. */
  textureSize: number,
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

  const step = cell * 0.5;
  const colors = [...new Set(parts.map((part) => part.color))];

  /** Moves a point onto the surface and finds everything the mesh needs. */
  function createVertex(start: Point) {
    let point = start;
    const normal = new Vector3();
    for (let round = 0; round < 3; round += 1) {
      const [x, y, z] = point;
      normal.set(
        field([x + step, y, z]) - field([x - step, y, z]),
        field([x, y + step, z]) - field([x, y - step, z]),
        field([x, y, z + step]) - field([x, y, z - step]),
      );
      normal.normalize();
      if (round === 2) break;
      const distance = field(point) * 0.8;
      point = [
        x - normal.x * distance,
        y - normal.y * distance,
        z - normal.z * distance,
      ];
    }

    const distances = parts.map((part) => distanceTo(part, point));
    const nearest = Math.min(...distances);
    const byBone = new Map<string, number>();
    const byColor = colors.map(() => Infinity);
    distances.forEach((distance, item) => {
      const { color, bone } = parts[item];
      const pull = Math.exp(-(distance - nearest) / (softness * 0.55));
      byBone.set(bone, (byBone.get(bone) ?? 0) + pull);
      const index = colors.indexOf(color);
      byColor[index] = Math.min(byColor[index], distance);
    });
    const strongest = [...byBone].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = strongest.reduce((sum, [, weight]) => sum + weight, 0);
    return {
      point,
      normal: normal.toArray(),
      byColor,
      color: byColor.indexOf(Math.min(...byColor)),
      joints: strongest.map(([bone]) => bones.indexOf(bone)),
      weights: strongest.map(([, weight]) => weight / total),
    };
  }

  const vertices = points.map(createVertex);
  const cuts = new Map<string, number>();
  const triangles: number[][] = colors.map(() => []);

  /** The point on an edge where one color changes into the other. */
  function cut(from: number, to: number) {
    const key = from < to ? `${from}-${to}` : `${to}-${from}`;
    const known = cuts.get(key);
    if (known !== undefined) return known;
    const [a, b] = from < to ? [from, to] : [to, from];
    const [first, second] = [vertices[a], vertices[b]];
    const gap = (vertex: typeof first) =>
      vertex.byColor[first.color] - vertex.byColor[second.color];
    const t = Math.min(0.95, Math.max(0.05, gap(first) / (gap(first) - gap(second))));
    vertices.push(
      createVertex(
        first.point.map((value, axis) => value + (second.point[axis] - value) * t) as Point,
      ),
    );
    cuts.set(key, vertices.length - 1);
    return vertices.length - 1;
  }

  for (let start = 0; start < index.length; start += 3) {
    const corners = [index[start], index[start + 1], index[start + 2]];
    const found = corners.map((corner) => vertices[corner].color);
    if (found[0] === found[1] && found[1] === found[2]) {
      triangles[found[0]].push(...corners);
      continue;
    }
    // Turn the triangle until the corner with the other color comes first.
    const alone = [0, 1, 2].find((item) => {
      const [next, last] = [(item + 1) % 3, (item + 2) % 3];
      return found[next] === found[last] && found[item] !== found[next];
    });
    if (alone === undefined) {
      const middle = createVertex(
        [0, 1, 2].map((axis) =>
          corners.reduce((sum, corner) => sum + vertices[corner].point[axis] / 3, 0),
        ) as Point,
      );
      vertices.push(middle);
      const center = vertices.length - 1;
      corners.forEach((corner, item) => {
        const next = cut(corner, corners[(item + 1) % 3]);
        const last = cut(corner, corners[(item + 2) % 3]);
        triangles[found[item]].push(corner, next, center, corner, center, last);
      });
      continue;
    }
    const [tip, right, left] = [0, 1, 2].map((item) => corners[(alone + item) % 3]);
    const [toRight, toLeft] = [cut(tip, right), cut(tip, left)];
    triangles[vertices[tip].color].push(tip, toRight, toLeft);
    triangles[vertices[right].color].push(toRight, right, left, toRight, left, toLeft);
  }

  return new Map(
    colors.map((color, item) => {
      // Each mesh only gets the points that it uses. A point on the border of two
      // texture directions is there twice.
      const used: number[] = [];
      const uv: number[] = [];
      const order = new Map<string, number>();
      const faces: number[] = [];
      for (let start = 0; start < triangles[item].length; start += 3) {
        const corners = triangles[item].slice(start, start + 3);
        const direction = facing(corners.map((corner) => vertices[corner].normal));
        for (const corner of corners) {
          const key = `${corner}-${direction}`;
          if (!order.has(key)) {
            order.set(key, used.length);
            used.push(corner);
            uv.push(...project(vertices[corner].point, direction, textureSize));
          }
          faces.push(order.get(key) as number);
        }
      }
      const read = (values: (vertex: (typeof vertices)[number]) => number[], count: number) =>
        used.flatMap((vertex) => {
          const list = values(vertices[vertex]);
          return Array.from({ length: count }, (_, place) => list[place] ?? 0);
        });
      const geometry = new BufferGeometry();
      const add = (name: string, data: Float32Array | Uint16Array, count: number) =>
        geometry.setAttribute(name, new BufferAttribute(data, count));
      add("position", new Float32Array(read((vertex) => vertex.point, 3)), 3);
      add("normal", new Float32Array(read((vertex) => vertex.normal, 3)), 3);
      add("skinIndex", new Uint16Array(read((vertex) => vertex.joints, 4)), 4);
      add("skinWeight", new Float32Array(read((vertex) => vertex.weights, 4)), 4);
      add("uv", new Float32Array(uv), 2);
      geometry.setIndex(faces);
      return [color, geometry];
    }),
  );
}
