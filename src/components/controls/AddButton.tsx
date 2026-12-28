import { Plus } from "lucide-react";
import { openAddMenu } from "../../commands/addMenu";
import { useUi } from "../../store/useUiStore";

export default function AddButton({ text }: { text?: string }) {
  const isOpen = useUi((state) => state.menu?.label === "Add object");

  return (
    <button
      type="button"
      className={`button ${text ? "" : "icon-button"}`}
      aria-label="Add object"
      aria-haspopup="menu"
      aria-expanded={isOpen}
      aria-keyshortcuts="Shift+A"
      data-tooltip="Add object"
      data-keys="Shift A"
      onClick={(event) => openAddMenu(event.currentTarget)}
    >
      <Plus size={16} aria-hidden="true" />
      {text && <span>{text}</span>}
    </button>
  );
}
