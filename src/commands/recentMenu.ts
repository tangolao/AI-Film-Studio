import { Film, FolderOpen } from "lucide-react";
import { openProject } from "../project/session";
import { useProject } from "../store/useProjectStore";
import { useUi } from "../store/useUiStore";
import type { MenuAction } from "./types";

const MAX_RECENT = 8;

/** Opens the list of recent projects in the place of the File menu. */
export function openRecentMenu() {
  const { projects } = useProject.getState();
  const { openMenu, setProjectDialog } = useUi.getState();
  const button = document.getElementById("file-menu");
  const box = button?.getBoundingClientRect();
  const isShown = !!box && box.width > 0;

  openMenu({
    label: "Recent projects",
    x: isShown ? box.left : 16,
    y: isShown ? box.bottom + 6 : 62,
    entries: [
      ...projects.slice(0, MAX_RECENT).map(
        ({ id, name }): MenuAction => ({
          label: name,
          Icon: Film,
          isChoice: true,
          isActive: () => useProject.getState().id === id,
          run: () => openProject(id),
        }),
      ),
      "separator",
      {
        label: "All projects",
        Icon: FolderOpen,
        run: () => setProjectDialog("browser"),
      },
    ],
  });
}
