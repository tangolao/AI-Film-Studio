import { beginGesture, endGesture } from "./history";

/**
 * Groups all edits into one undo step until the pointer goes up. The listeners
 * are on the window, so the gesture also ends when the pointer leaves the page.
 */
export function beginPointerGesture(label: string) {
  const events = ["pointerup", "pointercancel", "blur"] as const;

  function finish() {
    events.forEach((name) => window.removeEventListener(name, finish));
    endGesture();
  }

  beginGesture(label);
  events.forEach((name) => window.addEventListener(name, finish));
}
