import type { Part } from "./blob";
import {
  buildCharacter,
  createClip,
  eyelid,
  peaks,
  wave,
  type FacePart,
  type Rig,
  type Slots,
} from "./character";

const SKIN = "#d99a6c";
const HAIR = "#3a241b";
const SHIRT = "#2f8f8b";
const PANTS = "#33415e";
const SHOES = "#f0ede6";
const DARK = "#17110f";
const WHITE = "#fdfdfb";
const IRIS = "#6a4326";
const SHINE = "#ffffff";
const MOUTH = "#7a2426";

const slots: Slots = {
  [SKIN]: { name: "Skin", roughness: 0.7 },
  [HAIR]: { name: "Hair", roughness: 0.75 },
  [SHIRT]: { name: "Shirt", roughness: 0.92 },
  [PANTS]: { name: "Trousers", roughness: 0.92 },
  [SHOES]: { name: "Shoes", roughness: 0.6 },
  [WHITE]: { name: "Eyeballs", roughness: 0.28 },
  [IRIS]: { name: "Irises", roughness: 0.28 },
  [DARK]: { name: "Pupils", roughness: 0.2 },
  [SHINE]: { name: "Eye shine", roughness: 0.3 },
  [MOUTH]: { name: "Mouth", roughness: 0.5 },
};

const sides = [
  ["L", 1],
  ["R", -1],
] as const;

const rig: Rig = {
  Root: { parent: null, at: [0, 0, 0] },
  Hips: { parent: "Root", at: [0, 0.68, 0] },
  Spine: { parent: "Hips", at: [0, 0.8, 0] },
  Chest: { parent: "Spine", at: [0, 0.94, 0] },
  Neck: { parent: "Chest", at: [0, 1.08, 0] },
  Head: { parent: "Neck", at: [0, 1.15, 0.01] },
  UpperArmL: { parent: "Chest", at: [0.145, 1.02, 0] },
  LowerArmL: { parent: "UpperArmL", at: [0.235, 0.85, 0] },
  HandL: { parent: "LowerArmL", at: [0.3, 0.7, 0.015] },
  UpperArmR: { parent: "Chest", at: [-0.145, 1.02, 0] },
  LowerArmR: { parent: "UpperArmR", at: [-0.235, 0.85, 0] },
  HandR: { parent: "LowerArmR", at: [-0.3, 0.7, 0.015] },
  UpperLegL: { parent: "Hips", at: [0.075, 0.64, 0] },
  LowerLegL: { parent: "UpperLegL", at: [0.08, 0.37, 0.005] },
  FootL: { parent: "LowerLegL", at: [0.08, 0.09, 0] },
  UpperLegR: { parent: "Hips", at: [-0.075, 0.64, 0] },
  LowerLegR: { parent: "UpperLegR", at: [-0.08, 0.37, 0.005] },
  FootR: { parent: "LowerLegR", at: [-0.08, 0.09, 0] },
};

const parts: Part[] = [
  { bone: "Hips", color: PANTS, center: [0, 0.675, 0], radius: [0.136, 0.09, 0.105] },
  { bone: "Spine", color: SHIRT, center: [0, 0.8, 0], radius: [0.128, 0.11, 0.1] },
  { bone: "Chest", color: SHIRT, center: [0, 0.94, 0], radius: [0.142, 0.125, 0.102] },
  { bone: "Neck", color: SKIN, from: [0, 1.05, 0], to: [0, 1.15, 0.005], startRadius: 0.05, endRadius: 0.048, blend: 0.03 },
  { bone: "Head", color: SKIN, center: [0, 1.3, 0.015], radius: [0.168, 0.176, 0.16], blend: 0.03 },
  { bone: "Head", color: SKIN, center: [0, 1.205, 0.06], radius: [0.105, 0.075, 0.095], blend: 0.05 },
  { bone: "Head", color: SKIN, center: [0, 1.272, 0.184], radius: [0.022, 0.022, 0.026], blend: 0.02 },
  // Hair: the back of the head, the top, and a fringe.
  { bone: "Head", color: HAIR, center: [0, 1.33, -0.045], radius: [0.186, 0.178, 0.15], blend: 0.015 },
  { bone: "Head", color: HAIR, center: [0, 1.44, 0.02], radius: [0.158, 0.072, 0.15], blend: 0.025 },
  { bone: "Head", color: HAIR, center: [0.075, 1.425, 0.115], radius: [0.092, 0.042, 0.058], blend: 0.025 },
  { bone: "Head", color: HAIR, center: [-0.07, 1.435, 0.11], radius: [0.086, 0.036, 0.056], blend: 0.025 },
  { bone: "Head", color: HAIR, center: [0.02, 1.515, -0.02], radius: [0.07, 0.04, 0.07], blend: 0.05 },
  ...sides.flatMap(([side, x]): Part[] => [
    { bone: "Head", color: SKIN, center: [x * 0.17, 1.275, 0.012], radius: [0.024, 0.038, 0.028], blend: 0.012 },
    { bone: `UpperArm${side}`, color: SHIRT, from: [x * 0.14, 1.015, 0], to: [x * 0.205, 0.905, 0], startRadius: 0.056, endRadius: 0.055, blend: 0.035 },
    { bone: `UpperArm${side}`, color: SKIN, from: [x * 0.205, 0.905, 0], to: [x * 0.235, 0.85, 0], startRadius: 0.04, endRadius: 0.038, blend: 0.006 },
    { bone: `LowerArm${side}`, color: SKIN, from: [x * 0.235, 0.85, 0], to: [x * 0.3, 0.71, 0.015], startRadius: 0.038, endRadius: 0.03, blend: 0.015 },
    { bone: `Hand${side}`, color: SKIN, center: [x * 0.318, 0.66, 0.02], radius: [0.03, 0.05, 0.038], blend: 0.022 },
    { bone: `Hand${side}`, color: SKIN, from: [x * 0.305, 0.68, 0.045], to: [x * 0.3, 0.645, 0.07], startRadius: 0.014, endRadius: 0.012, blend: 0.012 },
    { bone: `UpperLeg${side}`, color: PANTS, from: [x * 0.073, 0.63, 0], to: [x * 0.08, 0.37, 0.005], startRadius: 0.073, endRadius: 0.058, blend: 0.02 },
    { bone: `LowerLeg${side}`, color: PANTS, from: [x * 0.08, 0.37, 0.005], to: [x * 0.08, 0.12, 0], startRadius: 0.058, endRadius: 0.052, blend: 0.015 },
    { bone: `Foot${side}`, color: SHOES, center: [x * 0.082, 0.048, 0.035], radius: [0.056, 0.048, 0.102], blend: 0.01 },
  ]),
];

const face: FacePart[] = [
  ...sides.flatMap(([, x]): FacePart[] => [
    { color: WHITE, mesh: "Eyeballs", at: [x * 0.062, 1.306, 0.147], size: [0.035, 0.04, 0.03] },
    { color: IRIS, mesh: "Irises", at: [x * 0.06, 1.305, 0.161], size: [0.022, 0.026, 0.0185] },
    { color: DARK, mesh: "Pupils", at: [x * 0.059, 1.305, 0.169], size: [0.0135, 0.0165, 0.0125] },
    { color: SHINE, mesh: "Eye shine", at: [x * 0.059 + 0.007, 1.315, 0.18], size: [0.0045, 0.0052, 0.003], detail: 8 },
    eyelid([x * 0.062, 1.306, 0.144], 0.043, SKIN),
    {
      color: HAIR,
      mesh: "Eyebrows",
      at: [x * 0.064, 1.365, 0.157],
      size: [0.032, 0.0075, 0.009],
      rotation: [0, x * 0.35, x * -0.1],
      detail: 10,
      morphs: { browsUp: (point) => point.setY(point.y + 2.6) },
    },
  ]),
  {
    color: MOUTH,
    mesh: "Mouth",
    at: [0, 1.213, 0.1605],
    size: [0.038, 0.024, 0.012],
    detail: 18,
    shape: (point) => point.setY(point.y * 0.12 + point.x ** 2 * 0.22),
    morphs: {
      mouthOpen: (point) => point.setY(point.y * 0.95 - 0.2),
      smile: (point) =>
        point.set(point.x * 1.4, point.y * 0.16 + point.x ** 2 * 0.8, point.z - point.x ** 2 * 0.5),
    },
  },
];

export function buildPerson() {
  const character = buildCharacter({
    slots,
    name: "Person",
    rig,
    parts,
    face,
    headBone: "Head",
    cell: 0.0165,
    softness: 0.05,
    textureSize: 0.6,
  });

  // The arms hang closer to the body than in the rest pose.
  const DOWN = 0.32;
  const breathing = {
    Spine: { turn: [wave(0.012, 2), 0, 0] as const },
    Chest: { turn: [wave(0.018, 2, 0.1), 0, 0] as const },
  };

  const idle = createClip(
    "Idle",
    4,
    {
      ...breathing,
      Head: { turn: [wave(0.03, 1), wave(0.1, 1, 0.3), wave(0.03, 1)] },
      UpperArmL: { turn: [wave(0.03, 1), 0, wave(0.02, 2, 0, -DOWN)] },
      UpperArmR: { turn: [wave(-0.03, 1), 0, wave(0.02, 2, 0.5, DOWN)] },
      LowerArmL: { turn: [() => -0.15, 0, 0] },
      LowerArmR: { turn: [() => -0.15, 0, 0] },
    },
    character,
    { blink: peaks([0.18, 0.61, 0.67], 0.026), smile: () => 0.35 },
  );

  const knee = (shift: number) => (phase: number) =>
    0.12 + 0.85 * Math.max(0, Math.cos((phase + shift + 0.5) * Math.PI * 2));
  const walk = createClip(
    "Walk",
    1.1,
    {
      Hips: { turn: [0, wave(0.07), wave(0.025)], move: [0, wave(0.014, 2, 0.1), 0] },
      Spine: { turn: [() => 0.05, wave(-0.08), 0] },
      Head: { turn: [() => -0.04, wave(0.04), 0] },
      UpperLegL: { turn: [wave(0.5, 1, 0), 0, 0] },
      LowerLegL: { turn: [knee(0), 0, 0] },
      FootL: { turn: [wave(0.2, 1, 0.2), 0, 0] },
      UpperLegR: { turn: [wave(0.5, 1, 0.5), 0, 0] },
      LowerLegR: { turn: [knee(0.5), 0, 0] },
      FootR: { turn: [wave(0.2, 1, 0.7), 0, 0] },
      UpperArmL: { turn: [wave(0.5, 1, 0.5), 0, () => -DOWN] },
      LowerArmL: { turn: [wave(0.2, 1, 0.5, -0.45), 0, 0] },
      UpperArmR: { turn: [wave(0.5, 1, 0), 0, () => DOWN] },
      LowerArmR: { turn: [wave(0.2, 1, 0, -0.45), 0, 0] },
    },
    character,
    { smile: () => 0.25 },
  );

  // Moves from rest to a raised arm and back.
  const raise = (phase: number) =>
    Math.min(1, Math.sin(Math.min(1, Math.min(phase, 1 - phase) * 5) * (Math.PI / 2)));
  const waveClip = createClip(
    "Wave",
    2.4,
    {
      ...breathing,
      Head: { turn: [0, (phase) => -0.12 * raise(phase), (phase) => 0.1 * raise(phase)] },
      UpperArmL: { turn: [0, 0, () => -DOWN] },
      LowerArmL: { turn: [() => -0.15, 0, 0] },
      UpperArmR: { turn: [0, 0, (phase) => DOWN - 2 * raise(phase)] },
      LowerArmR: {
        turn: [
          (phase) => -0.15 * (1 - raise(phase)),
          0,
          (phase) => raise(phase) * (-0.75 + 0.35 * Math.sin(phase * Math.PI * 10)),
        ],
      },
    },
    character,
    { smile: (phase) => 0.35 + 0.65 * raise(phase), browsUp: raise },
  );

  const talk = createClip(
    "Talk",
    3,
    {
      ...breathing,
      Head: { turn: [wave(0.06, 3), wave(0.12, 1), wave(0.05, 2)] },
      UpperArmL: { turn: [wave(0.16, 2, 0, -0.25), 0, () => -DOWN * 0.8] },
      LowerArmL: { turn: [wave(0.25, 3, 0, -0.95), 0, 0] },
      UpperArmR: { turn: [wave(0.14, 2, 0.4, -0.2), 0, () => DOWN * 0.8] },
      LowerArmR: { turn: [wave(0.22, 3, 0.4, -0.85), 0, 0] },
    },
    character,
    {
      mouthOpen: (phase) =>
        Math.max(0, Math.sin(phase * Math.PI * 22)) *
        (0.55 + 0.45 * Math.sin(phase * Math.PI * 8)),
      browsUp: peaks([0.25, 0.7], 0.1, 0.8),
      blink: peaks([0.4, 0.85], 0.035),
    },
  );
  return { scene: character.root, clips: [idle, walk, waveClip, talk] };
}
