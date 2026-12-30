import type { Easing } from "./types";

/** Changes the speed of a movement. Both ends stay at zero and one. */
export function ease(easing: Easing, value: number) {
  const time = Math.min(1, Math.max(0, value));
  if (easing === "in") return time * time;
  if (easing === "out") return 1 - (1 - time) ** 2;
  if (easing === "inOut") {
    return time < 0.5 ? 2 * time * time : 1 - 2 * (1 - time) ** 2;
  }
  return time;
}
