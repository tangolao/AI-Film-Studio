import { commands } from "./commands";
import type { Command, CommandId, Shortcut } from "./types";

const keyLabels: Record<string, string> = {
  " ": "Space",
  Escape: "Esc",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
};

/** The keys to show for a shortcut, such as ["Shift", "E"]. */
export function shortcutKeys({ key, shift }: Shortcut) {
  const label = keyLabels[key] ?? key;
  return shift ? ["Shift", label] : [label];
}

/** The value for the aria-keyshortcuts attribute. */
export function ariaShortcuts(command: Command) {
  return command.shortcuts
    ?.map(({ key, shift }) => {
      const name = key === " " ? "Space" : key;
      return shift ? `Shift+${name}` : name;
    })
    .join(" ");
}

/**
 * Reads the pressed key. Letters and numbers also work when the keyboard is
 * set to a non-Latin language, such as Thai.
 */
function readKey(event: KeyboardEvent) {
  if (/^[a-z]$/i.test(event.key)) return event.key.toUpperCase();
  if (/^[0-9?]$/.test(event.key)) return event.key;
  if (/^Key[A-Z]$/.test(event.code)) return event.code.slice(3);
  if (/^Digit[0-9]$/.test(event.code)) return event.code.slice(5);
  return event.key;
}

/** Finds a command. If two share a key, the one that can run is used. */
export function findShortcut(event: KeyboardEvent): CommandId | undefined {
  const pressed = readKey(event);
  const isLetter = /^[A-Z]$/.test(pressed);

  let disabledId: CommandId | undefined;

  for (const [id, command] of commands) {
    const matches = command.shortcuts?.some(
      ({ key, shift = false }) =>
        key === pressed && (!isLetter || shift === event.shiftKey),
    );
    if (!matches) continue;
    if (!command.isDisabled?.()) return id;
    disabledId ??= id;
  }

  return disabledId;
}
