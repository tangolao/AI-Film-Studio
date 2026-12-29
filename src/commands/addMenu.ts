import { Clapperboard } from "lucide-react";
import { lightTypes } from "../lighting/types";
import { primitiveKinds } from "../scene/types";
import { applyShotPreset, selectedSubjects } from "../cinema/actions";
import { getShotPreset, shotPresetIds } from "../cinema/shotPresets";
import { useUi } from "../store/useUiStore";
import type { MenuEntry } from "./types";

const addMenu: MenuEntry[] = [
  ...primitiveKinds.map((kind) => `add.${kind}` as const),
  "separator",
  ...lightTypes.map((type) => `add.light.${type}` as const),
  "lighting.studio",
  "separator",
  "add.camera",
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

/** Adds a camera that frames the selected objects. */
export function openPresetMenu(button: Element) {
  const box = button.getBoundingClientRect();
  useUi.getState().openMenu({
    label: "Shot presets",
    x: box.left,
    y: box.bottom + 6,
    entries: shotPresetIds.map((id) => ({
      label: getShotPreset(id).name,
      Icon: Clapperboard,
      run: () => {
        applyShotPreset(id, selectedSubjects());
      },
      isDisabled: () => selectedSubjects().length < getShotPreset(id).subjects,
    })),
  });
}
