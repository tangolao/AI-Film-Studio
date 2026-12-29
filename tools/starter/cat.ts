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

const FUR = "#e08a3c";
const STRIPE = "#b9622a";
const CREAM = "#fbe9cf";
const PINK = "#ee9a94";
const DARK = "#1d1512";
const IRIS = "#5fae5b";
const WHITE = "#fdfdfb";
const SHINE = "#ffffff";
const WHISKER = "#fff7ea";
const NOSE = "#d9706c";
const MOUTH = "#6b1f22";

const slots: Slots = {
  [FUR]: { name: "Fur" },
  [STRIPE]: { name: "Stripes" },
  [CREAM]: { name: "Light fur" },
  [PINK]: { name: "Inner ears" },
  [WHITE]: { name: "Eyeballs", roughness: 0.28 },
  [IRIS]: { name: "Irises", roughness: 0.28 },
  [DARK]: { name: "Pupils", roughness: 0.2 },
  [SHINE]: { name: "Eye shine", roughness: 0.3 },
  [WHISKER]: { name: "Whiskers", roughness: 0.6 },
  [NOSE]: { name: "Nose", roughness: 0.4 },
  [MOUTH]: { name: "Mouth", roughness: 0.5 },
};

const rig: Rig = {
  Root: { parent: null, at: [0, 0, 0] },
  Hips: { parent: "Root", at: [0, 0.22, -0.1] },
  Chest: { parent: "Hips", at: [0, 0.24, 0.05] },
  Head: { parent: "Chest", at: [0, 0.34, 0.12] },
  EarL: { parent: "Head", at: [0.085, 0.51, 0.13] },
  EarR: { parent: "Head", at: [-0.085, 0.51, 0.13] },
  Tail1: { parent: "Hips", at: [0, 0.26, -0.19] },
  Tail2: { parent: "Tail1", at: [0, 0.3, -0.27] },
  Tail3: { parent: "Tail2", at: [0, 0.39, -0.32] },
  Tail4: { parent: "Tail3", at: [0, 0.48, -0.31] },
  FrontLegL: { parent: "Chest", at: [0.065, 0.2, 0.09] },
  FrontPawL: { parent: "FrontLegL", at: [0.065, 0.1, 0.09] },
  FrontLegR: { parent: "Chest", at: [-0.065, 0.2, 0.09] },
  FrontPawR: { parent: "FrontLegR", at: [-0.065, 0.1, 0.09] },
  BackLegL: { parent: "Hips", at: [0.07, 0.2, -0.12] },
  BackPawL: { parent: "BackLegL", at: [0.07, 0.1, -0.13] },
  BackLegR: { parent: "Hips", at: [-0.07, 0.2, -0.12] },
  BackPawR: { parent: "BackLegR", at: [-0.07, 0.1, -0.13] },
};

const sides = [
  ["L", 1],
  ["R", -1],
] as const;

const parts: Part[] = [
  { bone: "Hips", color: FUR, center: [0, 0.225, -0.1], radius: [0.1, 0.098, 0.12] },
  { bone: "Chest", color: FUR, center: [0, 0.24, 0.05], radius: [0.096, 0.102, 0.11] },
  { bone: "Chest", color: CREAM, center: [0, 0.232, 0.095], radius: [0.066, 0.08, 0.088] },
  { bone: "Head", color: FUR, center: [0, 0.42, 0.14], radius: [0.148, 0.126, 0.122] },
  { bone: "Head", color: CREAM, center: [0.034, 0.378, 0.238], radius: [0.046, 0.036, 0.036], blend: 0.03 },
  { bone: "Head", color: CREAM, center: [-0.034, 0.378, 0.238], radius: [0.046, 0.036, 0.036], blend: 0.02 },
  { bone: "Head", color: CREAM, center: [0, 0.35, 0.215], radius: [0.04, 0.028, 0.036], blend: 0.02 },
  // Stripes sit just above the fur.
  ...[-0.04, 0, 0.04].map(
    (x): Part => ({
      bone: "Head",
      color: STRIPE,
      from: [x, 0.5, 0.215],
      to: [x * 1.25, 0.542, 0.15],
      startRadius: 0.006,
      endRadius: 0.011,
      blend: 0.012,
    }),
  ),
  ...[-0.15, -0.085, -0.02].map(
    (z): Part => ({
      bone: "Hips",
      color: STRIPE,
      center: [0, 0.262, z],
      radius: [0.082, 0.066, 0.014],
      blend: 0.012,
    }),
  ),
  ...sides.flatMap(([side, x]): Part[] => [
    { bone: `Ear${side}`, color: FUR, from: [x * 0.083, 0.5, 0.13], to: [x * 0.115, 0.6, 0.125], startRadius: 0.05, endRadius: 0.012, blend: 0.03 },
    { bone: `Ear${side}`, color: PINK, from: [x * 0.086, 0.525, 0.162], to: [x * 0.112, 0.583, 0.133], startRadius: 0.024, endRadius: 0.008, blend: 0.008 },
    { bone: `FrontLeg${side}`, color: FUR, from: [x * 0.065, 0.19, 0.09], to: [x * 0.065, 0.1, 0.09], startRadius: 0.043, endRadius: 0.034, blend: 0.028 },
    { bone: `FrontPaw${side}`, color: FUR, from: [x * 0.065, 0.1, 0.09], to: [x * 0.065, 0.045, 0.095], startRadius: 0.034, endRadius: 0.032, blend: 0.015 },
    { bone: `FrontPaw${side}`, color: CREAM, center: [x * 0.065, 0.03, 0.108], radius: [0.039, 0.03, 0.05], blend: 0.012 },
    { bone: `BackLeg${side}`, color: FUR, center: [x * 0.07, 0.175, -0.12], radius: [0.052, 0.078, 0.07], blend: 0.028 },
    { bone: `BackPaw${side}`, color: FUR, from: [x * 0.07, 0.115, -0.13], to: [x * 0.07, 0.045, -0.13], startRadius: 0.036, endRadius: 0.031, blend: 0.015 },
    { bone: `BackPaw${side}`, color: CREAM, center: [x * 0.07, 0.03, -0.115], radius: [0.039, 0.03, 0.05], blend: 0.012 },
  ]),
  { bone: "Tail1", color: FUR, from: [0, 0.255, -0.18], to: [0, 0.3, -0.27], startRadius: 0.032, endRadius: 0.03, blend: 0.03 },
  { bone: "Tail2", color: STRIPE, from: [0, 0.3, -0.27], to: [0, 0.39, -0.32], startRadius: 0.03, endRadius: 0.03, blend: 0.012 },
  { bone: "Tail3", color: FUR, from: [0, 0.39, -0.32], to: [0, 0.48, -0.31], startRadius: 0.03, endRadius: 0.03, blend: 0.012 },
  { bone: "Tail4", color: CREAM, from: [0, 0.48, -0.31], to: [0, 0.55, -0.27], startRadius: 0.03, endRadius: 0.026, blend: 0.012 },
];

const face: FacePart[] = [
  ...sides.flatMap(([, x]): FacePart[] => [
    { color: WHITE, mesh: "Eyeballs", at: [x * 0.057, 0.43, 0.231], size: [0.037, 0.042, 0.03] },
    { color: IRIS, mesh: "Irises", at: [x * 0.055, 0.429, 0.2435], size: [0.028, 0.034, 0.021] },
    { color: DARK, mesh: "Pupils", at: [x * 0.054, 0.429, 0.2525], size: [0.018, 0.026, 0.0145] },
    { color: SHINE, mesh: "Eye shine", at: [x * 0.054 + 0.008, 0.441, 0.265], size: [0.006, 0.0072, 0.003], detail: 8 },
    eyelid([x * 0.057, 0.43, 0.2275], 0.046, FUR),
    ...[-1, 0, 1].map(
      (row): FacePart => ({
        color: WHISKER,
        mesh: "Whiskers",
        at: [x * 0.115, 0.378 + row * 0.011, 0.246],
        size: [0.052, 0.0012, 0.0012],
        rotation: [0, x * 0.35, x * row * 0.16],
        detail: 6,
      }),
    ),
  ]),
  { color: NOSE, mesh: "Nose", at: [0, 0.4, 0.27], size: [0.0145, 0.0095, 0.009], detail: 10 },
  {
    color: MOUTH,
    mesh: "Mouth",
    at: [0, 0.362, 0.2585],
    size: [0.026, 0.018, 0.01],
    detail: 16,
    // Closed, the mouth is a thin line with raised corners.
    shape: (point) => point.setY(point.y * 0.12 + point.x ** 2 * 0.35),
    morphs: {
      mouthOpen: (point) => point.setY(point.y * 0.95 - 0.35),
      smile: (point) =>
        point.set(point.x * 1.35, point.y * 0.14 + point.x ** 2 * 0.95, point.z),
    },
  },
];

const legs = [
  ["FrontLegL", "FrontPawL", 0],
  ["BackLegR", "BackPawR", 0.06],
  ["FrontLegR", "FrontPawR", 0.5],
  ["BackLegL", "BackPawL", 0.56],
] as const;

export function buildCat() {
  const character = buildCharacter({
    slots,
    name: "Cat",
    rig,
    parts,
    face,
    headBone: "Head",
    cell: 0.0105,
    softness: 0.045,
    textureSize: 0.4,
  });

  const tail = (size: number, repeats: number) =>
    Object.fromEntries(
      [1, 2, 3, 4].map((number) => [
        `Tail${number}`,
        {
          turn: [
            wave(size * 0.3, repeats, 0.1 * number),
            0,
            wave(size, repeats, -0.12 * number),
          ] as const,
        },
      ]),
    );

  const idle = createClip(
    "Idle",
    4,
    {
      Chest: { turn: [wave(0.02, 2), 0, 0], move: [0, wave(0.003, 2), 0] },
      Head: { turn: [wave(0.04, 1), wave(0.14, 1, 0.2), wave(0.04, 1)] },
      EarL: { turn: [0, 0, peaks([0.35, 0.42], 0.03, -0.35)] },
      EarR: { turn: [0, 0, peaks([0.72], 0.03, 0.35)] },
      ...tail(0.22, 1),
    },
    character,
    { blink: peaks([0.22, 0.68, 0.74], 0.028) },
  );

  const walk = createClip(
    "Walk",
    1,
    {
      Hips: { turn: [0, wave(0.05), wave(0.05)], move: [0, wave(0.006, 2), 0] },
      Chest: { turn: [wave(0.02, 2), wave(-0.07), wave(-0.04)] },
      Head: { turn: [wave(0.05, 2, 0.2), wave(0.03), 0] },
      ...Object.fromEntries(
        legs.flatMap(([leg, paw, shift]) => [
          [leg, { turn: [wave(0.55, 1, shift), 0, 0] }],
          [
            paw,
            {
              turn: [
                // The paw lifts while the leg swings forward.
                (phase: number) =>
                  0.75 *
                  Math.max(0, Math.cos((phase + shift + 0.5) * Math.PI * 2)),
                0,
                0,
              ],
            },
          ],
        ]),
      ),
      ...tail(0.16, 1),
    },
    character,
  );

  const talk = createClip(
    "Talk",
    2,
    {
      Chest: { turn: [wave(0.02, 2), 0, 0] },
      Head: { turn: [wave(0.07, 3), wave(0.12, 1), wave(0.06, 2)] },
      ...tail(0.18, 1),
    },
    character,
    {
      mouthOpen: (phase) =>
        Math.max(0, Math.sin(phase * Math.PI * 14)) *
        (0.55 + 0.45 * Math.sin(phase * Math.PI * 6)),
      smile: wave(0.2, 1, 0, 0.3),
      blink: peaks([0.45], 0.05),
    },
  );
  return { scene: character.root, clips: [idle, walk, talk] };
}
