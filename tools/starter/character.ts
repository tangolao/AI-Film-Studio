import {
  AnimationClip,
  Bone,
  BufferAttribute,
  Euler,
  Group,
  MeshStandardMaterial,
  NumberKeyframeTrack,
  Quaternion,
  QuaternionKeyframeTrack,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  Vector3,
  VectorKeyframeTrack,
  type BufferGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildBlob, type Part } from "./blob";

type Point = [number, number, number];

/** Bones with their parent and their joint position in the model. */
export type Rig = Record<string, { parent: string | null; at: Point }>;

/** A small part of the face. Morph targets move its points. */
export type FacePart = {
  color: string;
  /** The mesh that this part belongs to. */
  mesh: string;
  at: Point;
  size: Point;
  rotation?: Point;
  detail?: number;
  /** Changes a point of the unit sphere before size and place are applied. */
  shape?: (point: Vector3) => Vector3;
  morphs?: Record<string, (point: Vector3) => Vector3>;
};

/** The material slot for each color, such as "Fur". */
export type Slots = Record<string, { name: string; roughness?: number }>;

type CharacterOptions = {
  slots: Slots;
  name: string;
  rig: Rig;
  parts: Part[];
  face: FacePart[];
  headBone: string;
  cell: number;
  softness: number;
  textureSize: number;
};

function facePart(
  { at, size, rotation = [0, 0, 0], detail = 14, ...rest }: FacePart,
  morphNames: string[],
  bone: number,
): BufferGeometry {
  const geometry = new SphereGeometry(1, detail, Math.ceil(detail * 0.7));
  const { shape = (point) => point, morphs = {} } = rest;
  const sphere = geometry.getAttribute("position").clone();
  const turn = new Quaternion().setFromEuler(new Euler(...rotation));

  function place(change: (point: Vector3) => Vector3) {
    const next = sphere.clone();
    for (let index = 0; index < next.count; index += 1) {
      const point = change(new Vector3().fromBufferAttribute(sphere, index))
        .multiply(new Vector3(...size))
        .applyQuaternion(turn)
        .add(new Vector3(...at));
      next.setXYZ(index, point.x, point.y, point.z);
    }
    return next;
  }

  const base = place(shape);
  geometry.setAttribute("position", base);
  geometry.computeVertexNormals();
  if (morphNames.length > 0) geometry.morphTargetsRelative = true;
  const targets = morphNames.map((name) => {
    const target = morphs[name] ? place(morphs[name]) : base.clone();
    for (let index = 0; index < target.count; index += 1) {
      target.setXYZ(
        index,
        target.getX(index) - base.getX(index),
        target.getY(index) - base.getY(index),
        target.getZ(index) - base.getZ(index),
      );
    }
    return target;
  });
  if (targets.length > 0) geometry.morphAttributes.position = targets;

  const { count } = base;
  const repeat = (values: number[]) =>
    Array.from({ length: count * 4 }, (_, index) => values[index % 4]);
  geometry.setAttribute(
    "skinIndex",
    new BufferAttribute(new Uint16Array(repeat([bone, 0, 0, 0])), 4),
  );
  geometry.setAttribute(
    "skinWeight",
    new BufferAttribute(new Float32Array(repeat([1, 0, 0, 0])), 4),
  );
  return geometry;
}

/** An upper eyelid. It is folded away until the "blink" target closes it. */
export function eyelid(at: Point, radius: number, color: string): FacePart {
  const closed = (point: Vector3) => {
    // Only the front half of the ball is an eyelid.
    const front = point.clone();
    front.z = Math.abs(front.z);
    return front;
  };
  return {
    color,
    mesh: "Eyelids",
    at,
    size: [radius, radius, radius],
    shape: (point) =>
      closed(point)
        .applyAxisAngle(new Vector3(1, 0, 0), -1.9)
        .multiplyScalar(0.55)
        .add(new Vector3(0, 0.2, -0.75)),
    morphs: { blink: closed },
  };
}

export function buildCharacter(options: CharacterOptions) {
  const { name, rig, parts, face, slots, headBone, cell, softness, textureSize } =
    options;
  const names = Object.keys(rig);
  const bones = names.map((boneName) => {
    const bone = new Bone();
    bone.name = boneName;
    return bone;
  });
  const boneOf = (boneName: string) => bones[names.indexOf(boneName)];
  const root = new Group();
  root.name = name;
  for (const [boneName, { parent, at }] of Object.entries(rig)) {
    const bone = boneOf(boneName);
    const start = parent ? rig[parent].at : [0, 0, 0];
    bone.position.set(at[0] - start[0], at[1] - start[1], at[2] - start[2]);
    (parent ? boneOf(parent) : root).add(bone);
  }
  root.updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);

  const materials = new Map(
    Object.entries(slots).map(([color, { name: slot, roughness = 0.82 }]) => [
      color,
      new MeshStandardMaterial({ name: slot, color, roughness }),
    ]),
  );
  function addMesh(meshName: string, color: string, geometry: BufferGeometry) {
    const mesh = new SkinnedMesh(geometry, materials.get(color));
    mesh.name = meshName;
    root.add(mesh);
    mesh.bind(skeleton);
    return mesh;
  }

  for (const [color, geometry] of buildBlob(
    parts,
    names,
    cell,
    softness,
    textureSize,
  )) {
    addMesh(slots[color].name, color, geometry);
  }

  const morphMeshes: Record<string, string[]> = {};
  for (const meshName of new Set(face.map((part) => part.mesh))) {
    const own = face.filter((part) => part.mesh === meshName);
    const morphNames = [
      ...new Set(own.flatMap((part) => Object.keys(part.morphs ?? {}))),
    ];
    const mesh = addMesh(
      meshName,
      own[0].color,
      mergeGeometries(
        own.map((part) => facePart(part, morphNames, names.indexOf(headBone))),
      ),
    );
    if (morphNames.length === 0) continue;
    mesh.morphTargetDictionary = Object.fromEntries(
      morphNames.map((morph, index) => [morph, index]),
    );
    mesh.morphTargetInfluences = morphNames.map(() => 0);
    for (const morph of morphNames) {
      morphMeshes[morph] = [...(morphMeshes[morph] ?? []), meshName];
    }
  }
  return { root, boneOf, morphMeshes };
}

type Character = ReturnType<typeof buildCharacter>;
type Curve = (phase: number) => number;
type Curves = readonly [Curve | 0, Curve | 0, Curve | 0];
type Pose = { turn?: Curves; move?: Curves };

/** Samples movement functions. The phase goes from 0 to 1 in one loop. */
export function createClip(
  name: string,
  duration: number,
  poses: Record<string, Pose>,
  { boneOf, morphMeshes }: Pick<Character, "boneOf" | "morphMeshes">,
  morphs: Record<string, Curve> = {},
) {
  const steps = Math.round(duration * 20);
  const phases = Array.from({ length: steps + 1 }, (_, index) => index / steps);
  const times = phases.map((phase) => phase * duration);
  const read = (curve: Curve | 0, phase: number) => (curve ? curve(phase) : 0);

  const tracks = Object.entries(poses).flatMap(([bone, { turn, move }]) => {
    const list = [];
    if (turn) {
      const values = phases.flatMap((phase) => {
        const [x, y, z] = turn.map((curve) => read(curve, phase));
        return new Quaternion().setFromEuler(new Euler(x, y, z)).toArray();
      });
      list.push(new QuaternionKeyframeTrack(`${bone}.quaternion`, times, values));
    }
    if (move) {
      const rest = boneOf(bone).position.toArray();
      const values = phases.flatMap((phase) =>
        move.map((curve, axis) => rest[axis] + read(curve, phase)),
      );
      list.push(new VectorKeyframeTrack(`${bone}.position`, times, values));
    }
    return list;
  });
  const morphTracks = Object.entries(morphs).flatMap(([morph, curve]) =>
    morphMeshes[morph].map(
      (mesh) =>
        new NumberKeyframeTrack(
          `${mesh}.morphTargetInfluences[${morph}]`,
          times,
          phases.map((phase) => curve(phase)),
        ),
    ),
  );
  return new AnimationClip(name, duration, [...tracks, ...morphTracks]);
}

/** A sine wave with a number of repeats in one loop. */
export function wave(size: number, repeats = 1, shift = 0, middle = 0): Curve {
  return (phase) =>
    middle + size * Math.sin((phase * repeats + shift) * Math.PI * 2);
}

/** Short peaks at the given phases, for example to blink. */
export function peaks(at: number[], width: number, size = 1): Curve {
  return (phase) =>
    size *
    Math.max(0, ...at.map((center) => 1 - Math.abs(phase - center) / width));
}
