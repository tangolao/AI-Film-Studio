import type { Easing } from "../../../cinema/types";
import type { Facing } from "../../../sequence/types";

export const easingOptions: Record<Easing, string> = {
  linear: "At the same speed",
  in: "Start slowly",
  out: "End slowly",
  inOut: "Start and end slowly",
};

export const facingOptions: Record<Facing, string> = {
  path: "Look where it goes",
  turn: "Turn from start to end",
  fixed: "Keep the start rotation",
};
