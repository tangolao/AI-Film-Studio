import { commands } from "./commands";
import type { Command, CommandId, Shortcut } from "./types";

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

const keyLabels: Record<string, string> = {
  " ": "Space",
  Escape: "Esc",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Delete: "Del",
  Backspace: "⌫",
  Enter: "↵",
};

/** The keys to show for a shortcut, such as ["Shift", "E"]. */
export function shortcutKeys({ key, shift, mod }: Shortcut) {
  return [
    ...(mod ? [isMac ? "⌘" : "Ctrl"] : []),
    ...(shift ? ["Shift"] : []),
    keyLabels[key] ?? key,
  ];
}

/** The value for the aria-keyshortcuts attribute. */
export function ariaShortcuts(command: Command) {
  return command.shortcuts
    ?.map(({ key, shift, mod }) =>
      [
        ...(mod ? [isMac ? "Meta" : "Control"] : []),
        ...(shift ? ["Shift"] : []),
        key === " " ? "Space" : key,
      ].join("+"),
    )
    .join(" ");
}

/**
 * Reads the pressed key. Letters and numbers also work when the keyboard is
 * set to a non-Latin language, such as Thai.
 */
function readKey(event: KeyboardEvent) {
  if (/^[a-z]$/i.test(event.key)) return event.key.toUpperCase();
  if (/^[0-9?.,]$/.test(event.key)) return event.key;
  if (/^Key[A-Z]$/.test(event.code)) return event.code.slice(3);
  if (/^Digit[0-9]$/.test(event.code)) return event.code.slice(5);
  if (event.code === "Period") return ".";
  if (event.code === "Comma") return ",";
  return event.key;
}

/** Finds a command. If two share a key, the one that can run is used. */
export function findShortcut(event: KeyboardEvent): CommandId | undefined {
  const pressed = readKey(event);
  const hasMod = isMac ? event.metaKey : event.ctrlKey;
  // Leave all other combinations to the browser and the system.
  if (event.altKey || (isMac ? event.ctrlKey : event.metaKey)) return;
  // Other keys, such as "?", need Shift on some keyboards but not on others.
  const usesShift = /^[A-Z0-9]$/.test(pressed);

  let disabledId: CommandId | undefined;

  for (const [id, command] of commands) {
    const matches = command.shortcuts?.some(
      ({ key, shift = false, mod = false }) =>
        key === pressed &&
        mod === hasMod &&
        (!usesShift || shift === event.shiftKey),
    );
    if (!matches || command.isHidden?.()) continue;
    if (command.isAvailable) {
      if (!command.isAvailable()) continue;
      // It keeps the key, also when it has nothing to do. Otherwise Delete in
      // an empty timeline would delete the selected object.
      return id;
    }
    if (!command.isDisabled?.()) return id;
    disabledId ??= id;
  }

  return disabledId;
}
