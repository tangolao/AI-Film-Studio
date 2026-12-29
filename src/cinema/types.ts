import type { ObjectId, Vector } from "../scene/types";

/*
 * Cinematic cameras and the shots of a film as plain JSON data. evaluate.ts
 * calculates where a camera is at any time. The camera that the user flies
 * around with in the editor is not in here.
 */

export const projections = ["perspective", "orthographic"] as const;
export type Projection = (typeof projections)[number];

/** Width and height. Sensors use millimeters, and frames only the ratio. */
export type Size = { width: number; height: number };

/** What a camera looks at. An offset is in the space of the object. */
export type CameraTarget =
  | { type: "none" }
  | { type: "point"; point: Vector }
  | { type: "object"; objectId: ObjectId; offset: Vector };

/** "target" uses the point that the camera looks at. */
export type CameraFocus =
  | { mode: "manual" }
  | { mode: "target" }
  | { mode: "object"; objectId: ObjectId; offset: Vector };

export const moveTypes = [
  "static",
  "pan",
  "tilt",
  "dollyIn",
  "dollyOut",
  "truckLeft",
  "truckRight",
  "pedestalUp",
  "pedestalDown",
  "orbit",
  "tracking",
  "crane",
] as const;
export type MoveType = (typeof moveTypes)[number];

export const easings = ["linear", "in", "out", "inOut"] as const;
export type Easing = (typeof easings)[number];

/**
 * One movement of a camera. The time counts from the start of the shot that
 * uses the camera, or from the start of the film when no shot uses it.
 */
export type CameraMove = {
  type: MoveType;
  start: number;
  duration: number;
  /** In meters. */
  distance: number;
  /** In radians, for a pan, a tilt, and an orbit. */
  angle: number;
  easing: Easing;
};

/** Blur like behind a real lens. The size follows the f-number. */
export type DepthOfField = {
  enabled: boolean;
  fStop: number;
  /** The largest blur, from 0 to 1. More looks grainy. */
  maxBlur: number;
};

export type CameraData = {
  projection: Projection;
  /** In millimeters. */
  focalLength: number;
  sensor: Size;
  /** Enlarges the middle of the picture, like a crop. */
  zoom: number;
  /** The visible height in meters, for orthographic cameras. */
  orthoHeight: number;
  near: number;
  far: number;
  aspect: Size;
  target: CameraTarget;
  /** Leans the picture to one side, in radians, also with a target. */
  roll: number;
  /** Moves together with the target object. */
  follow: boolean;
  /** How many seconds the camera needs to react to its target. */
  smoothing: number;
  focus: CameraFocus;
  /** The manual focus distance in meters. */
  focusDistance: number;
  depthOfField: DepthOfField;
  move: CameraMove;
};

/** The first way to describe a shot: a place and a point to look at. */
export type Viewpoint = { position: Vector; target: Vector };

/**
 * How a shot starts. "smooth" flies from the last camera to this one. It is a
 * movement in the scene and does not mix two pictures.
 */
export type ShotTransition = { type: "cut" | "smooth"; duration: number };

/** One part of the film. */
export type Shot = {
  id: string;
  name: string;
  /** In seconds. */
  duration: number;
  /** Without a camera, the shot shows its viewpoint. */
  cameraId: ObjectId | null;
  viewpoint: Viewpoint;
  transition: ShotTransition;
};

export type FilmSettings = {
  shots: Shot[];
  /** The main camera, for the preview, for new shots, and for exports. */
  activeCameraId: ObjectId | null;
};
