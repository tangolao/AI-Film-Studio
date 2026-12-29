import { useEditor } from "../store/useEditorStore";
import { useScene } from "../store/useSceneStore";
import { ancestorsOf } from "./hierarchy";
import type { ObjectId } from "./types";

export function selectedIds() {
  return useEditor.getState().selectedIds;
}

/** Selects objects and leaves out the ones that no longer exist. */
export function select(ids: ObjectId[]) {
  const scene = useScene.getState();
  const { closedIds, update } = useEditor.getState();
  const existing = ids.filter((id) => scene.objects[id]);

  // Open the parents so the selection is visible in the outliner.
  const parents = new Set(
    existing.flatMap((id) =>
      ancestorsOf(scene, id).map((parent) => parent.id),
    ),
  );
  update({
    selectedIds: existing,
    renamingId: null,
    closedIds: closedIds.some((id) => parents.has(id))
      ? closedIds.filter((id) => !parents.has(id))
      : closedIds,
  });
}
