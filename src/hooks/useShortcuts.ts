import { useEffect } from "react";
import { getCommand, runCommand } from "../commands/commands";
import { findShortcut } from "../commands/shortcuts";
import type { CommandId } from "../commands/types";
import { useUi } from "../store/useUiStore";

const TEXT_FIELDS =
  'input:not([type="range"]), textarea, select, [contenteditable="true"]';

// Sliders, resize handles, tabs, and the object tree use these keys.
const VALUE_CONTROLS =
  'input[type="range"], [role="separator"], [role="tree"], [role="tab"]';
// These work while the user types. Undo is only for a field without new text,
// because the browser undoes the typing itself.
const WORKS_IN_TEXT: CommandId[] = ["file.save", "file.saveAs", "file.open"];
const HISTORY: CommandId[] = ["edit.undo", "edit.redo"];

function worksInField(id: CommandId, field: Element) {
  if (WORKS_IN_TEXT.includes(id)) return true;
  return HISTORY.includes(id) && field.matches('[data-draft="none"]');
}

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

      const id = findShortcut(event);
      const isDialogOpen = document.querySelector("dialog[open]") !== null;
      if (useUi.getState().menu || isDialogOpen) {
        // Do not open the save dialog of the browser over a studio dialog.
        if (id && WORKS_IN_TEXT.includes(id)) event.preventDefault();
        return;
      }
      if (!id) return;

      const target = event.target instanceof Element ? event.target : null;
      const field = target?.closest(TEXT_FIELDS);
      if (field && !worksInField(id, field)) return;
      if (VALUE_KEYS.test(event.key) && target?.closest(VALUE_CONTROLS)) return;

      // Space presses a button that was reached with Tab. After a mouse click
      // the button keeps focus, but Space should still play or pause.
      if (event.key === " " && usesTab && target?.closest("button")) return;

      event.preventDefault();
      if (event.repeat && !getCommand(id).repeats) return;
      // Leaving a field saves its text, so the command includes it.
      if (field instanceof HTMLElement && WORKS_IN_TEXT.includes(id)) {
        field.blur();
      }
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
