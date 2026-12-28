import { useUi } from "../store/useUiStore";

/**
 * The viewport first fills the browser window. The browser is then asked for
 * real fullscreen, which some browsers refuse, so the mode works without it.
 */
export function enterFullscreen() {
  useUi.getState().setFullscreen(true);
  document.documentElement.requestFullscreen?.().catch(() => {
    // The viewport still fills the window.
  });
}

export function exitFullscreen() {
  useUi.getState().setFullscreen(false);
  if (document.fullscreenElement) void document.exitFullscreen();
}

export function toggleFullscreen() {
  if (useUi.getState().fullscreen) exitFullscreen();
  else enterFullscreen();
}
