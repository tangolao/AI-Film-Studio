/* Shadow maps are only drawn again after something changed. */

/** React and the material system need a few frames after a change. */
const FRAMES = 3;
let framesLeft = FRAMES;
let version = 0;

export function refreshShadows() {
  framesLeft = FRAMES;
  version += 1;
}

/**
 * Draws the shadows again for a picture of another moment. The scene itself did
 * not change, so other pictures stay as they are.
 */
export function redrawShadows() {
  framesLeft = FRAMES;
}

/** Another number means that the scene can look different. */
export function sceneVersion() {
  return version;
}

/** Returns true while the shadows must be drawn in this frame. */
export function takeShadowUpdate() {
  if (framesLeft === 0) return false;
  framesLeft -= 1;
  return true;
}
