import { useRef } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { viewportMenu } from "../commands/menus";
import { useUi } from "../store/useUiStore";

const MAX_CLICK_DISTANCE = 4;

/**
 * Opens the viewport menu on right-click. Right-drag already pans the camera,
 * so the menu waits for the button to go up and opens only without movement.
 */
export function useViewportMenu() {
  const start = useRef<{ x: number; y: number } | null>(null);

  function open(x: number, y: number) {
    useUi.getState().openMenu({
      label: "Viewport",
      entries: viewportMenu,
      x,
      y,
    });
  }

  return {
    onPointerDownCapture(event: PointerEvent) {
      const isMenuClick =
        event.button === 2 || (event.button === 0 && event.ctrlKey);
      start.current = isMenuClick
        ? { x: event.clientX, y: event.clientY }
        : null;
    },
    onPointerUpCapture(event: PointerEvent) {
      if (!start.current) return;
      const { x, y } = start.current;
      start.current = null;
      const distance = Math.hypot(event.clientX - x, event.clientY - y);
      if (distance <= MAX_CLICK_DISTANCE) open(event.clientX, event.clientY);
    },
    onContextMenu(event: MouseEvent) {
      event.preventDefault();
      // A long press on a touch screen has no right button.
      const { pointerType } = event.nativeEvent as globalThis.PointerEvent;
      if (pointerType === "touch") open(event.clientX, event.clientY);
    },
  };
}
