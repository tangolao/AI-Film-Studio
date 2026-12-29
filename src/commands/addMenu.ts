import { primitiveKinds } from "../scene/types";
import { useUi } from "../store/useUiStore";
import type { MenuEntry } from "./types";

const addMenu: MenuEntry[] = [
  ...primitiveKinds.map((kind) => `add.${kind}` as const),
  "separator",
  "add.group",
  "separator",
  "assets.show",
  "assets.import",
];

/** Opens the menu below a button, or in the 3D view for the shortcut. */
export function openAddMenu(button?: Element) {
  const anchor = button ?? document.getElementById("viewport");
  const box = anchor?.getBoundingClientRect();
  if (!box) return;

  useUi.getState().openMenu({
    label: "Add object",
    entries: addMenu,
    x: button ? box.left : box.left + box.width / 2 - 110,
    y: button ? box.bottom + 6 : box.top + box.height / 4,
  });
}
