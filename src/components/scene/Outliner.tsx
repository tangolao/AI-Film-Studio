import { useMemo, useRef, useState } from "react";
import type { DragEvent, KeyboardEvent, MouseEvent } from "react";
import { Search } from "lucide-react";
import { objectMenu, outlinerMenu } from "../../commands/menus";
import {
  reparent,
  select,
  selectedIds,
  startRename,
  toggleSelect,
} from "../../scene/actions";
import { canSetParent, isLocked, visibleRows } from "../../scene/hierarchy";
import type { ObjectId } from "../../scene/types";
import { activeIdOf, useEditor } from "../../store/useEditorStore";
import AddButton from "../controls/AddButton";
import { useScene } from "../../store/useSceneStore";
import { contextMenu } from "../../utils/contextMenu";
import OutlinerRow, { type DropPlace } from "./OutlinerRow";

type DropTarget = { id: ObjectId | null; place: DropPlace };

/** Finds the new parent and the next sibling for a drop. */
function readDrop({ id, place }: DropTarget) {
  const { objects, rootIds } = useScene.getState();
  if (!id) return { parentId: null, beforeId: null };
  if (place === "inside") return { parentId: id, beforeId: null };

  const { parentId } = objects[id];
  if (place === "before") return { parentId, beforeId: id };
  const siblings = parentId ? objects[parentId].childIds : rootIds;
  return { parentId, beforeId: siblings[siblings.indexOf(id) + 1] ?? null };
}

export default function Outliner() {
  const scene = useScene();
  const closedIds = useEditor((state) => state.closedIds);
  const activeId = useEditor(activeIdOf);
  const [search, setSearch] = useState("");
  const [drop, setDrop] = useState<DropTarget | null>(null);
  const dragged = useRef<ObjectId[]>([]);
  const tree = useRef<HTMLDivElement>(null);

  const rows = useMemo(
    () => visibleRows(scene, closedIds, search),
    [scene, closedIds, search],
  );
  const ids = rows.map((row) => row.object.id);
  const tabStop = activeId && ids.includes(activeId) ? activeId : ids[0];

  function toggleOpen(id: ObjectId) {
    const { closedIds: closed, update } = useEditor.getState();
    update({
      closedIds: closed.includes(id)
        ? closed.filter((item) => item !== id)
        : [...closed, id],
    });
  }

  function selectRow(id: ObjectId, event: MouseEvent) {
    if (event.metaKey || event.ctrlKey) {
      toggleSelect(id);
    } else if (event.shiftKey && activeId && ids.includes(activeId)) {
      // Select all rows between the active object and this one.
      const from = ids.indexOf(activeId);
      const to = ids.indexOf(id);
      const range = ids.slice(Math.min(from, to), Math.max(from, to) + 1);
      select(from < to ? range : range.reverse());
    } else {
      select([id]);
    }
  }

  function openRowMenu(id: ObjectId, event: MouseEvent) {
    if (!selectedIds().includes(id)) select([id]);
    contextMenu("Object", objectMenu)(event);
  }

  function focusRow(id: ObjectId) {
    select([id]);
    tree.current
      ?.querySelector<HTMLElement>(`[data-id="${id}"]`)
      ?.focus({ preventScroll: true });
  }

  function handleKeys(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const index = ids.indexOf(tabStop);
    const row = rows[index];
    if (!row) return;
    const { id, childIds, parentId } = row.object;
    const isOpen = search !== "" || !closedIds.includes(id);

    let next: ObjectId | null | undefined;
    if (event.key === "ArrowDown") next = ids[index + 1];
    else if (event.key === "ArrowUp") next = ids[index - 1];
    else if (event.key === "Home") next = ids[0];
    else if (event.key === "End") next = ids.at(-1);
    else if (event.key === "ArrowRight") {
      if (childIds.length > 0 && !isOpen) toggleOpen(id);
      else next = childIds[0];
    } else if (event.key === "ArrowLeft") {
      if (childIds.length > 0 && isOpen && !search) toggleOpen(id);
      else next = parentId;
    } else if (event.key === "Enter") {
      startRename(id);
    } else {
      return;
    }

    event.preventDefault();
    if (next && ids.includes(next)) focusRow(next);
  }

  function startDrag(id: ObjectId, event: DragEvent) {
    if (!selectedIds().includes(id)) select([id]);
    dragged.current = selectedIds();
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", scene.objects[id].name);
  }

  function showDrop(target: DropTarget, event: DragEvent) {
    if (dragged.current.length === 0) return;
    event.stopPropagation();

    const { parentId } = readDrop(target);
    const canDrop =
      (!parentId || !isLocked(scene, parentId)) &&
      dragged.current.some(
        (id) =>
          id !== target.id &&
          !isLocked(scene, id) &&
          canSetParent(scene, id, parentId),
      );
    if (!canDrop) {
      setDrop(null);
      return;
    }

    // The browser only allows a drop when the default action is stopped.
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (drop?.id !== target.id || drop.place !== target.place) setDrop(target);
  }

  function dragOverRow(id: ObjectId, event: DragEvent) {
    const box = event.currentTarget.getBoundingClientRect();
    const position = (event.clientY - box.top) / box.height;
    const showsChildren =
      scene.objects[id].childIds.length > 0 && !closedIds.includes(id);

    let place: DropPlace = "inside";
    if (position < 0.28) place = "before";
    // Below an open parent is its first child, so "after" would be unclear.
    else if (position > 0.72 && !showsChildren) place = "after";
    showDrop({ id, place }, event);
  }

  function finishDrag() {
    dragged.current = [];
    setDrop(null);
  }

  function dropObjects(event: DragEvent) {
    event.preventDefault();
    if (drop) {
      const { parentId, beforeId } = readDrop(drop);
      reparent(dragged.current, parentId, beforeId);
    }
    finishDrag();
  }

  return (
    <div className="outliner">
      <div className="search-row">
        <label className="search">
          <Search size={14} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search objects"
            aria-label="Search objects"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setSearch("");
            }}
          />
        </label>
        <AddButton />
      </div>

      <div
        ref={tree}
        className="outliner-tree"
        role="tree"
        aria-label="Scene objects"
        aria-multiselectable="true"
        data-drop-root={(drop && !drop.id) || undefined}
        onKeyDown={handleKeys}
        onClick={(event) => {
          if (event.target === event.currentTarget) select([]);
        }}
        onContextMenu={contextMenu("Scene", outlinerMenu)}
        onDragOver={(event) => showDrop({ id: null, place: "inside" }, event)}
        onDragLeave={(event) => {
          const next = event.relatedTarget;
          if (!(next instanceof Node && event.currentTarget.contains(next))) {
            setDrop(null);
          }
        }}
        onDrop={dropObjects}
        onDragEnd={finishDrag}
      >
        {rows.map(({ object, level }) => (
          <OutlinerRow
            key={object.id}
            object={object}
            level={level}
            isOpen={search !== "" || !closedIds.includes(object.id)}
            isTabStop={object.id === tabStop}
            drop={drop?.id === object.id ? drop.place : null}
            onToggle={toggleOpen}
            onSelect={selectRow}
            onMenu={openRowMenu}
            onDragStart={startDrag}
            onDragOver={dragOverRow}
          />
        ))}
        {rows.length === 0 && (
          <p className="hint">
            {search
              ? `No object matches “${search}”.`
              : "The scene is empty. Add an object to start."}
          </p>
        )}
      </div>
    </div>
  );
}
