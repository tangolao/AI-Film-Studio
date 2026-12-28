import { useEffect, useRef } from "react";
import type { CSSProperties, DragEvent, MouseEvent } from "react";
import { ChevronRight, Eye, EyeOff, Lock, LockOpen } from "lucide-react";
import {
  renameObject,
  setLocked,
  setVisible,
  startRename,
} from "../../scene/actions";
import { isLocked, isVisible } from "../../scene/hierarchy";
import type { ObjectId, SceneObject } from "../../scene/types";
import { activeIdOf, useEditor } from "../../store/useEditorStore";
import { useScene } from "../../store/useSceneStore";
import TextField from "../controls/TextField";
import { objectIcon } from "./objectIcon";

export type DropPlace = "before" | "inside" | "after";

type Props = {
  object: SceneObject;
  level: number;
  isOpen: boolean;
  /** Only one row can be reached with Tab. Arrow keys move between rows. */
  isTabStop: boolean;
  drop: DropPlace | null;
  onToggle: (id: ObjectId) => void;
  onSelect: (id: ObjectId, event: MouseEvent) => void;
  onMenu: (id: ObjectId, event: MouseEvent) => void;
  onDragStart: (id: ObjectId, event: DragEvent) => void;
  onDragOver: (id: ObjectId, event: DragEvent) => void;
};

function stop(event: MouseEvent) {
  event.stopPropagation();
}

export default function OutlinerRow({
  object,
  level,
  isOpen,
  isTabStop,
  drop,
  onToggle,
  onSelect,
  onMenu,
  onDragStart,
  onDragOver,
}: Props) {
  const { id, name } = object;
  const ref = useRef<HTMLDivElement>(null);
  const selected = useEditor((state) => state.selectedIds.includes(id));
  const active = useEditor((state) => activeIdOf(state) === id);
  const renaming = useEditor((state) => state.renamingId === id);
  // These two also look at the parents.
  const shown = useScene((state) => isVisible(state, id));
  const locked = useScene((state) => isLocked(state, id));
  const Icon = objectIcon(object);
  const hasChildren = object.childIds.length > 0;

  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <div
      ref={ref}
      role="treeitem"
      className="outliner-row"
      aria-label={name}
      aria-level={level}
      aria-selected={selected}
      aria-expanded={hasChildren ? isOpen : undefined}
      tabIndex={isTabStop ? 0 : -1}
      data-id={id}
      data-active={active || undefined}
      data-hidden={!shown || undefined}
      data-drop={drop ?? undefined}
      style={{ "--level": level - 1 } as CSSProperties}
      draggable={!renaming && !locked}
      onClick={(event) => onSelect(id, event)}
      onDoubleClick={() => startRename(id)}
      onContextMenu={(event) => onMenu(id, event)}
      onDragStart={(event) => onDragStart(id, event)}
      onDragOver={(event) => onDragOver(id, event)}
    >
      <button
        type="button"
        className="row-button chevron"
        tabIndex={-1}
        aria-label={isOpen ? `Close ${name}` : `Open ${name}`}
        style={{ visibility: hasChildren ? undefined : "hidden" }}
        onClick={(event) => {
          stop(event);
          onToggle(id);
        }}
        onDoubleClick={stop}
      >
        <ChevronRight size={14} aria-hidden="true" data-open={isOpen} />
      </button>
      <Icon size={15} aria-hidden="true" className="row-icon" />

      {renaming ? (
        <TextField
          label={`New name for ${name}`}
          value={name}
          autoFocus
          onCommit={(text) => renameObject(id, text)}
          onClose={() => {
            useEditor.getState().update({ renamingId: null });
            ref.current?.focus({ preventScroll: true });
          }}
        />
      ) : (
        <span className="row-name">{name}</span>
      )}

      <button
        type="button"
        className="row-button"
        tabIndex={-1}
        aria-label={object.locked ? `Unlock ${name}` : `Lock ${name}`}
        data-tooltip={object.locked ? "Unlock" : "Lock"}
        data-on={locked || undefined}
        onClick={(event) => {
          stop(event);
          setLocked([id], !object.locked);
        }}
        onDoubleClick={stop}
      >
        {locked ? <Lock size={13} /> : <LockOpen size={13} />}
      </button>
      <button
        type="button"
        className="row-button"
        tabIndex={-1}
        aria-label={object.visible ? `Hide ${name}` : `Show ${name}`}
        data-tooltip={object.visible ? "Hide" : "Show"}
        data-on={!shown || undefined}
        onClick={(event) => {
          stop(event);
          setVisible([id], !object.visible);
        }}
        onDoubleClick={stop}
      >
        {shown ? <Eye size={13} /> : <EyeOff size={13} />}
      </button>
    </div>
  );
}
