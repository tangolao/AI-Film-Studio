import { useEffect } from "react";
import { getCommand, runCommand } from "../commands/commands";
import { findShortcut } from "../commands/shortcuts";
import { useUi } from "../store/useUiStore";

const TEXT_FIELDS =
  'input:not([type="range"]), textarea, select, [contenteditable="true"]';

// Sliders, resize handles, tabs, and the object tree use these keys.
const VALUE_CONTROLS =
  'input[type="range"], [role="separator"], [role="tree"], [role="tab"]';
const VALUE_KEYS = /^(Arrow|Home$|End$|Page)/;

export function useShortcuts() {
  useEffect(() => {
    // True after Tab moves the focus, false after a click.
    let usesTab = false;

    function handlePointer() {
      usesTab = false;
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Tab") usesTab = true;
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const { menu, shortcutsOpen } = useUi.getState();
      if (menu || shortcutsOpen) return;

      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(TEXT_FIELDS)) return;
      if (VALUE_KEYS.test(event.key) && target?.closest(VALUE_CONTROLS)) return;

      // Space presses a button that was reached with Tab. After a mouse click
      // the button keeps focus, but Space should still play or pause.
      if (event.key === " " && usesTab && target?.closest("button")) return;

      const id = findShortcut(event);
      if (!id) return;

      event.preventDefault();
      if (event.repeat && !getCommand(id).repeats) return;
      runCommand(id);
    }

    window.addEventListener("keydown", handleKey);
    window.addEventListener("pointerdown", handlePointer, true);
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("pointerdown", handlePointer, true);
    };
  }, []);
}
