import { Box3, Vector3 } from "three";
import type { Vector } from "../scene/types";
import { halfHeight, ratioOf } from "./lens";
import type { CameraData } from "./types";

/*
 * Places a camera for common kinds of shots. This is only geometry from the
 * boxes around the subjects. It works best with characters that stand upright
 * and look along their own Z axis. It does not know about walls.
 */

export type Subject = {
  box: Box3;
  /** The direction that the subject looks in. */
  front: Vector3;
};

export type ShotPlan = {
  position: Vector;
  /** The point in the middle of the picture. */
  lookAt: Vector;
  /** The subject that is sharp, by its place in the list. */
  focusOn: number;
  /** A point on that subject. */
  focusPoint: Vector;
  roll: number;
};

type Lens = Pick<CameraData, "focalLength" | "sensor" | "zoom" | "aspect">;

type Preset = {
  name: string;
  hint: string;
  subjects: 1 | 2;
  /** A lens that suits the shot. The camera gets it as a start. */
  focalLength: number;
  plan: (subjects: Subject[], lens: Lens) => ShotPlan;
};

const SIDE = 0.42;

/** Turns a direction around the vertical axis. */
const turned = (direction: Vector3, angle: number) =>
  direction.clone().applyAxisAngle(new Vector3(0, 1, 0), angle);

function sizeOf({ box }: Subject) {
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  return { size, center, width: Math.hypot(size.x, size.z) };
}

/** The point at a part of the height. One is the top of the head. */
function pointAt(subject: Subject, part: number) {
  const { center, size } = sizeOf(subject);
  return center.setY(subject.box.min.y + size.y * part);
}

/** How far away a picture height, and a width, just fits. */
function distanceFor(lens: Lens, height: number, width = 0) {
  const half = halfHeight(lens);
  return Math.max(height / 2 / half, width / 2 / (half * ratioOf(lens.aspect)));
}

/** Shows a part of the height of one subject. */
function framed(
  [subject]: Subject[],
  lens: Lens,
  {
    from,
    to,
    angle = SIDE,
    up = 0,
    roll = 0,
    fitsWidth = false,
  }: {
    from: number;
    to: number;
    angle?: number;
    /** How far the camera looks down, in radians. */
    up?: number;
    roll?: number;
    fitsWidth?: boolean;
  },
): ShotPlan {
  const { size, width } = sizeOf(subject);
  const target = pointAt(subject, (from + to) / 2);
  const distance = distanceFor(
    lens,
    size.y * (to - from),
    fitsWidth ? width * 1.15 : 0,
  );
  const direction = turned(subject.front, angle);
  const position = target
    .clone()
    .addScaledVector(direction, Math.cos(up) * distance)
    .add(new Vector3(0, Math.sin(up) * distance, 0));
  // The front of the subject is nearer than its middle.
  const depth = Math.min(size.x, size.z) / 2;
  return {
    position: position.toArray(),
    lookAt: target.toArray(),
    focusOn: 0,
    focusPoint: target
      .clone()
      .addScaledVector(direction, Math.min(depth, size.y * 0.07))
      .toArray(),
    roll,
  };
}

export const shotPresets = {
  establishing: {
    name: "Establishing shot",
    hint: "Shows the whole place from above, so the viewer knows where the scene is.",
    subjects: 1,
    focalLength: 24,
    plan: ([subject], lens) => {
      const { size, center, width } = sizeOf(subject);
      const radius = Math.max(width, size.y) / 2;
      const direction = turned(subject.front, 0.7);
      const distance = distanceFor(lens, radius * 2.4, radius * 2.4) + radius * 0.4;
      const position = center
        .clone()
        .addScaledVector(direction, distance * 0.92)
        .add(new Vector3(0, distance * 0.4, 0));
      return {
        position: position.toArray(),
        lookAt: center.toArray(),
        focusOn: 0,
        focusPoint: center.toArray(),
        roll: 0,
      };
    },
  },
  wide: {
    name: "Wide shot",
    hint: "The subject is small, with a lot of space around.",
    subjects: 1,
    focalLength: 24,
    plan: (subjects, lens) =>
      framed(subjects, lens, { from: -0.7, to: 1.8, up: 0.12, fitsWidth: true }),
  },
  full: {
    name: "Full shot",
    hint: "The subject from head to feet.",
    subjects: 1,
    focalLength: 35,
    plan: (subjects, lens) =>
      framed(subjects, lens, { from: -0.12, to: 1.14, up: 0.04, fitsWidth: true }),
  },
  medium: {
    name: "Medium shot",
    hint: "From the waist up. Good for conversations.",
    subjects: 1,
    focalLength: 50,
    plan: (subjects, lens) => framed(subjects, lens, { from: 0.42, to: 1.1 }),
  },
  mediumClose: {
    name: "Medium close-up",
    hint: "From the chest up.",
    subjects: 1,
    focalLength: 50,
    plan: (subjects, lens) => framed(subjects, lens, { from: 0.56, to: 1.08 }),
  },
  closeUp: {
    name: "Close-up",
    hint: "The face fills the picture.",
    subjects: 1,
    focalLength: 85,
    plan: (subjects, lens) =>
      framed(subjects, lens, { from: 0.66, to: 1.05, angle: 0.3 }),
  },
  extremeClose: {
    name: "Extreme close-up",
    hint: "Only the eyes, or a small detail.",
    subjects: 1,
    focalLength: 85,
    plan: (subjects, lens) =>
      framed(subjects, lens, { from: 0.76, to: 0.94, angle: 0.2 }),
  },
  overShoulder: {
    name: "Over the shoulder",
    hint: "Looks past the first subject at the second one. Select two objects.",
    subjects: 2,
    focalLength: 50,
    plan: ([near, far], lens) => {
      const [nearHead, farHead] = [pointAt(near, 0.86), pointAt(far, 0.82)];
      const line = farHead.clone().sub(nearHead).setY(0);
      const gap = Math.max(0.01, line.length());
      line.normalize();
      const height = sizeOf(near).size.y;
      const right = new Vector3(-line.z, 0, line.x);
      // Far enough to see the back of the head at the edge of the picture.
      const back = Math.max(height * 0.42, distanceFor(lens, height * 0.62) - gap);
      const position = nearHead
        .clone()
        .addScaledVector(line, -back)
        .addScaledVector(right, height * 0.25)
        .add(new Vector3(0, height * 0.06, 0));
      const lookAt = farHead.clone().addScaledVector(right, height * 0.03);
      return {
        position: position.toArray(),
        lookAt: lookAt.toArray(),
        focusOn: 1,
        focusPoint: farHead.toArray(),
        roll: 0,
      };
    },
  },
  twoShot: {
    name: "Two-shot",
    hint: "Both subjects next to each other. Select two objects.",
    subjects: 2,
    focalLength: 35,
    plan: ([first, second], lens) => {
      const [a, b] = [pointAt(first, 0.74), pointAt(second, 0.74)];
      const line = b.clone().sub(a).setY(0);
      const side = new Vector3(line.z, 0, -line.x);
      if (side.lengthSq() < 1e-6) side.copy(first.front);
      side.normalize();
      // Choose the side that both look toward.
      const front = first.front.clone().add(second.front);
      if (front.dot(side) < 0) side.negate();
      const height = Math.max(sizeOf(first).size.y, sizeOf(second).size.y);
      const width = line.length() + height * 0.7;
      const center = a.clone().add(b).divideScalar(2);
      const position = center
        .clone()
        .addScaledVector(side, distanceFor(lens, height * 0.72, width));
      return {
        position: position.toArray(),
        lookAt: center.toArray(),
        focusOn: 0,
        focusPoint: a.toArray(),
        roll: 0,
      };
    },
  },
  highAngle: {
    name: "High angle",
    hint: "Looks down. The subject seems small or weak.",
    subjects: 1,
    focalLength: 35,
    plan: (subjects, lens) =>
      framed(subjects, lens, { from: -0.1, to: 1.25, up: 0.7, fitsWidth: true }),
  },
  lowAngle: {
    name: "Low angle",
    hint: "Looks up from near the ground. The subject seems strong.",
    subjects: 1,
    focalLength: 28,
    plan: (subjects, lens) => {
      const plan = framed(subjects, lens, { from: 0, to: 1.2, fitsWidth: true });
      const [subject] = subjects;
      const { size } = sizeOf(subject);
      const [x, , z] = plan.position;
      return {
        ...plan,
        position: [x, subject.box.min.y + size.y * 0.14, z],
        lookAt: pointAt(subject, 0.62).toArray(),
      };
    },
  },
  birdsEye: {
    name: "Bird's-eye view",
    hint: "Looks straight down.",
    subjects: 1,
    focalLength: 35,
    plan: ([subject], lens) => {
      const { size, center } = sizeOf(subject);
      const reach = Math.max(size.x, size.z, size.y * 0.8) * 1.7;
      const top = center.clone().setY(subject.box.max.y);
      const position = top
        .clone()
        .add(new Vector3(0, distanceFor(lens, reach, reach), 0));
      return {
        position: position.toArray(),
        lookAt: center.toArray(),
        focusOn: 0,
        focusPoint: top.toArray(),
        roll: 0,
      };
    },
  },
  dutch: {
    name: "Dutch angle",
    hint: "Leans to one side. It feels tense or strange.",
    subjects: 1,
    focalLength: 35,
    plan: (subjects, lens) =>
      framed(subjects, lens, { from: 0.36, to: 1.14, roll: 0.26 }),
  },
  pointOfView: {
    name: "Point of view",
    hint: "Shows what the first subject sees. A second subject is what it looks at.",
    subjects: 1,
    focalLength: 28,
    plan: (subjects) => {
      const [subject, seen] = subjects;
      const { size } = sizeOf(subject);
      // Just in front of the face, so the head is not in the picture.
      const reach = Math.min(size.x, size.z) / 2 + size.y * 0.06;
      const eyes = pointAt(subject, 0.88);
      const lookAt = seen
        ? pointAt(seen, 0.82)
        : eyes.clone().addScaledVector(subject.front, 4);
      const direction = lookAt.clone().sub(eyes).setY(0).normalize();
      return {
        position: eyes.addScaledVector(direction, reach).toArray(),
        lookAt: lookAt.toArray(),
        focusOn: seen ? 1 : 0,
        focusPoint: lookAt.toArray(),
        roll: 0,
      };
    },
  },
} satisfies Record<string, Preset>;
export type ShotPresetId = keyof typeof shotPresets;

export const shotPresetIds = Object.keys(shotPresets) as ShotPresetId[];
export const getShotPreset = (id: ShotPresetId): Preset => shotPresets[id];
