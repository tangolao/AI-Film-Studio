import { useRef } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { objectMenu, viewportMenu } from "../commands/menus";
import { select, selectedIds, toggleSelect } from "../scene/actions";
import { viewportRuntime } from "../scene/runtime";
import { editMotionEnd } from "../sequence/actions";
import { usePlayback } from "../store/usePlaybackStore";
import { useUi } from "../store/useUiStore";

const MAX_CLICK_DISTANCE = 4;

type Press = { x: number; y: number; isMenu: boolean };

/**
 * Handles clicks in the 3D view. A drag moves the camera or the gizmo, so only
 * a press and release in the same place selects an object or opens a menu.
 */
export function useViewportPointer() {
  const press = useRef<Press | null>(null);

  function openMenu(x: number, y: number) {
    const id = viewportRuntime.api?.pick(x, y) ?? null;
    if (id && !selectedIds().includes(id)) select([id]);
    useUi.getState().openMenu({
      label: id ? "Object" : "Viewport",
      entries: id ? objectMenu : viewportMenu,
      x,
      y,
    });
  }

  function click(x: number, y: number, isAdding: boolean) {
    const handle = viewportRuntime.api?.pickMotion(x, y);
    if (handle) {
      editMotionEnd(handle);
      return;
    }
    const id = viewportRuntime.api?.pick(x, y) ?? null;
    if (id) usePlayback.getState().update({ playing: false });

    if (id && isAdding) toggleSelect(id);
    else if (id) select([id]);
    else if (!isAdding) select([]);
  }

  return {
    onPointerDownCapture(event: PointerEvent) {
      viewportRuntime.gizmoPressed = false;
      const isCanvas = event.target instanceof HTMLCanvasElement;
      const isMenu =
        event.button === 2 || (event.button === 0 && event.ctrlKey);
      const isClick = isMenu || event.button === 0;
      press.current =
        isCanvas && isClick && event.isPrimary
          ? { x: event.clientX, y: event.clientY, isMenu }
          : null;
    },
    onPointerUpCapture(event: PointerEvent) {
      const start = press.current;
      press.current = null;
      if (!start || viewportRuntime.gizmoPressed) return;

      const { clientX: x, clientY: y } = event;
      if (Math.hypot(x - start.x, y - start.y) > MAX_CLICK_DISTANCE) return;
      if (start.isMenu) openMenu(x, y);
      else click(x, y, event.shiftKey || event.metaKey);
    },
    onContextMenu(event: MouseEvent) {
      event.preventDefault();
      // A long press on a touch screen has no right button.
      const { pointerType } = event.nativeEvent as globalThis.PointerEvent;
      if (pointerType !== "touch") return;
      press.current = null;
      openMenu(event.clientX, event.clientY);
    },
  };
}
