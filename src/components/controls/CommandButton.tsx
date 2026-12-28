import type { LucideIcon } from "lucide-react";
import { runCommand } from "../../commands/commands";
import { ariaShortcuts, shortcutKeys } from "../../commands/shortcuts";
import type { CommandId } from "../../commands/types";
import { useCommandState } from "../../hooks/useCommandState";

type Props = {
  id: CommandId;
  /** Shows text next to the icon. */
  text?: string;
  label?: string;
  Icon?: LucideIcon;
  className?: string;
};

export default function CommandButton({
  id,
  text,
  label,
  Icon,
  className = "",
}: Props) {
  const { command, active, disabled } = useCommandState(id);
  const ButtonIcon = Icon ?? command.Icon;
  const name = label ?? command.label;
  const keys = command.shortcuts?.[0];

  // aria-disabled keeps keyboard focus and the tooltip, unlike disabled.
  return (
    <button
      type="button"
      className={`button ${text ? "" : "icon-button"} ${className}`}
      aria-label={name}
      aria-pressed={active}
      aria-disabled={disabled || undefined}
      aria-keyshortcuts={ariaShortcuts(command)}
      data-tooltip={name}
      data-keys={keys && shortcutKeys(keys).join(" ")}
      onClick={() => runCommand(id)}
    >
      <ButtonIcon size={16} aria-hidden="true" />
      {text && <span>{text}</span>}
    </button>
  );
}
