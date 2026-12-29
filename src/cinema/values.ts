import type { CameraData, CameraMove, MoveType, Size } from "./types";

/* Start values, limits, and names for cameras. */

export const cameraLimits = {
  focalLength: [4, 1200],
  zoom: [0.1, 20],
  orthoHeight: [0.01, 1000],
  near: [0.001, 100],
  far: [0.1, 100_000],
  roll: [-Math.PI, Math.PI],
  smoothing: [0, 5],
  focusDistance: [0.01, 10_000],
} as const;

export const sensorLimits = [1, 200] as const;
export const ratioLimits = [0.1, 10] as const;
export const depthLimits = { fStop: [0.7, 64], maxBlur: [0, 1] } as const;
export const moveLimits = {
  start: [0, 36_000],
  duration: [0.1, 3600],
  distance: [-1000, 1000],
  angle: [-Math.PI * 20, Math.PI * 20],
} as const;
export const shotLimits = {
  duration: [0.1, 3600],
  transition: [0.05, 60],
} as const;

export const staticMove: CameraMove = {
  type: "static",
  start: 0,
  duration: 4,
  distance: 1,
  angle: Math.PI / 6,
  easing: "inOut",
};

export const defaultCamera: CameraData = {
  projection: "perspective",
  focalLength: 35,
  sensor: { width: 36, height: 24 },
  zoom: 1,
  orthoHeight: 4,
  near: 0.1,
  far: 1000,
  aspect: { width: 16, height: 9 },
  target: { type: "none" },
  roll: 0,
  follow: false,
  smoothing: 0,
  focus: { mode: "manual" },
  focusDistance: 4,
  depthOfField: { enabled: false, fStop: 2.8, maxBlur: 0.6 },
  move: staticMove,
};

export function createCameraData(values: Partial<CameraData> = {}): CameraData {
  return structuredClone({ ...defaultCamera, ...values });
}

export const lensPresets = [
  {
    focalLength: 14,
    name: "Ultra wide",
    hint: "Shows a whole room. Things near the edge look stretched, and distances look long.",
  },
  {
    focalLength: 24,
    name: "Wide angle",
    hint: "Shows a character with a lot of the place around. Movement feels fast.",
  },
  {
    focalLength: 35,
    name: "Environmental and cinematic",
    hint: "Shows a character and the place in balance. A common choice for films.",
  },
  {
    focalLength: 50,
    name: "Standard",
    hint: "Looks natural, without stretched edges or flat distances.",
  },
  {
    focalLength: 85,
    name: "Portrait",
    hint: "Keeps the shape of a face natural. The background looks closer and blurs easily.",
  },
  {
    focalLength: 135,
    name: "Telephoto",
    hint: "Shows a small area from far away. Distances look flat.",
  },
  {
    focalLength: 200,
    name: "Long telephoto",
    hint: "Shows a detail from very far away. The background looks large and near.",
  },
] as const;

export const sensorPresets = [
  { name: "Full frame, 36 × 24 mm", width: 36, height: 24 },
  { name: "Super 35, 24.9 × 18.7 mm", width: 24.9, height: 18.7 },
  { name: "Micro Four Thirds, 17.3 × 13 mm", width: 17.3, height: 13 },
  { name: "Phone, 9.8 × 7.3 mm", width: 9.8, height: 7.3 },
] as const;

export const aspectPresets = [
  { name: "16:9, standard video", width: 16, height: 9 },
  { name: "9:16, Shorts, Reels, TikTok", width: 9, height: 16 },
  { name: "1:1, square", width: 1, height: 1 },
  { name: "4:3, classic", width: 4, height: 3 },
  { name: "4:5, social media", width: 4, height: 5 },
  { name: "2.39:1, wide cinema", width: 2.39, height: 1 },
] as const;

/** The place of a size in a list of presets, or -1. */
export function presetIndex(presets: readonly Size[], size: Size) {
  return presets.findIndex(
    ({ width, height }) => width === size.width && height === size.height,
  );
}

type MoveInfo = {
  name: string;
  hint: string;
  /** The value that decides how far the movement goes. */
  uses: "distance" | "angle" | null;
  start: Partial<CameraMove>;
};

export const moveInfo: Record<MoveType, MoveInfo> = {
  static: { name: "Static", hint: "The camera does not move.", uses: null, start: {} },
  pan: {
    name: "Pan",
    hint: "Turns to the side without moving. A negative angle turns right.",
    uses: "angle",
    start: { angle: Math.PI / 6 },
  },
  tilt: {
    name: "Tilt",
    hint: "Turns up, or down with a negative angle.",
    uses: "angle",
    start: { angle: Math.PI / 12 },
  },
  dollyIn: {
    name: "Dolly in",
    hint: "Moves forward in the direction of the view.",
    uses: "distance",
    start: { distance: 1 },
  },
  dollyOut: {
    name: "Dolly out",
    hint: "Moves back from the subject.",
    uses: "distance",
    start: { distance: 1 },
  },
  truckLeft: {
    name: "Truck left",
    hint: "Moves to the left side.",
    uses: "distance",
    start: { distance: 1 },
  },
  truckRight: {
    name: "Truck right",
    hint: "Moves to the right side.",
    uses: "distance",
    start: { distance: 1 },
  },
  pedestalUp: {
    name: "Pedestal up",
    hint: "Moves straight up.",
    uses: "distance",
    start: { distance: 0.8 },
  },
  pedestalDown: {
    name: "Pedestal down",
    hint: "Moves straight down.",
    uses: "distance",
    start: { distance: 0.8 },
  },
  orbit: {
    name: "Orbit",
    hint: "Moves in a circle around the target, or around the focus point without a target.",
    uses: "angle",
    start: { angle: Math.PI / 3 },
  },
  tracking: {
    name: "Tracking",
    hint: "Moves along with the target object and sideways past it, and keeps looking at it.",
    uses: "distance",
    start: { distance: 1.5 },
  },
  crane: {
    name: "Crane",
    hint: "Rises and moves a little forward, and keeps looking at the same point.",
    uses: "distance",
    start: { distance: 1.5 },
  },
};
