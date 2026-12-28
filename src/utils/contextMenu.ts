import type { MouseEvent } from "react";
import type { MenuEntry } from "../commands/types";
import { useUi } from "../store/useUiStore";

/** Returns a handler that opens a studio menu instead of the browser menu. */
export function contextMenu(label: string, entries: MenuEntry[]) {
  return (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();

    let { clientX: x, clientY: y } = event;
    if (x === 0 && y === 0) {
      // The keyboard menu key can send an event without a position.
      const box = event.currentTarget.getBoundingClientRect();
      x = box.left + 16;
      y = box.top + 16;
    }
    useUi.getState().openMenu({ label, entries, x, y });
  };
}

/** Opens a menu below a button. */
export function openMenuBelow(
  button: Element,
  label: string,
  entries: MenuEntry[],
) {
  const { left, bottom } = button.getBoundingClientRect();
  useUi.getState().openMenu({ label, entries, x: left, y: bottom + 6 });
}
