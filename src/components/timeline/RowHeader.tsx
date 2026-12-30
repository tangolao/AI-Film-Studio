import {
  ChevronDown,
  ChevronRight,
  Clapperboard,
  EllipsisVertical,
  Eye,
  EyeOff,
  Folder,
  Headphones,
  Lock,
  LockOpen,
  Plus,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { memo, useState } from "react";
import { addShot } from "../../cinema/actions";
import { trackIcons } from "../../commands/timelineCommands";
import { addClipMenu, groupMenu, trackMenu } from "../../commands/timelineMenus";
import {
  moveTrackBy,
  renameGroup,
  renameTrack,
  selectObjectOfTrack,
  selectTrack,
  setTrackFlag,
  toggleClosed,
} from "../../sequence/actions";
import type { GroupRow, Row, TrackRow } from "../../sequence/rows";
import type { Track } from "../../sequence/types";
import { useSequenceView } from "../../store/useSequenceView";
import { currentShots } from "../../store/useTimelineStore";
import { useUi } from "../../store/useUiStore";
import { contextMenu, openMenuBelow } from "../../utils/contextMenu";
import TextField from "../controls/TextField";
import { dragTracks } from "./drag";
import { useTrackProblem } from "./useClipProblem";

function SmallButton({
  label,
  Icon,
  isActive,
  onPress,
  hasMenu,
}: {
  label: string;
  Icon: LucideIcon;
  isActive?: boolean;
  hasMenu?: boolean;
  onPress: (button: HTMLButtonElement) => void;
}) {
  return (
    <button
      type="button"
      className="row-button"
      aria-label={label}
      aria-pressed={isActive}
      aria-haspopup={hasMenu ? "menu" : undefined}
      data-tooltip={label}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => onPress(event.currentTarget)}
    >
      <Icon size={13} aria-hidden="true" />
    </button>
  );
}

function Flags({ tracks, name }: { tracks: Track[]; name: string }) {
  const ids = tracks.map(({ id }) => id);
  const isMuted = tracks.every(({ muted }) => muted);
  const isSolo = tracks.every(({ solo }) => solo);
  const isLocked = tracks.every(({ locked }) => locked);
  return (
    <>
      <SmallButton
        label={`Mute ${name}`}
        Icon={isMuted ? EyeOff : Eye}
        isActive={isMuted}
        onPress={() => setTrackFlag(ids, "muted", !isMuted)}
      />
      <SmallButton
        label={`Solo ${name}`}
        Icon={Headphones}
        isActive={isSolo}
        onPress={() => setTrackFlag(ids, "solo", !isSolo)}
      />
      <SmallButton
        label={`Lock ${name}`}
        Icon={isLocked ? Lock : LockOpen}
        isActive={isLocked}
        onPress={() => setTrackFlag(ids, "locked", !isLocked)}
      />
    </>
  );
}

function Name({
  id,
  name,
  onRename,
  onSelect,
}: {
  id: string;
  name: string;
  onRename: (name: string) => void;
  onSelect: () => void;
}) {
  const [isEditing, setEditing] = useState(false);
  if (isEditing) {
    return (
      <TextField
        label="Name"
        value={name}
        autoFocus
        onCommit={onRename}
        onClose={() => setEditing(false)}
      />
    );
  }
  return (
    <button
      type="button"
      className="track-name"
      title={name}
      onClick={(event) => {
        // The pointer already selected the row when it went down.
        if (event.detail === 0) onSelect();
      }}
      onDoubleClick={() => setEditing(true)}
      onKeyDown={(event) => {
        if (event.key === "F2") setEditing(true);
        const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
        if (!step || !event.altKey) return;
        event.preventDefault();
        moveTrackBy(id, step as 1 | -1);
      }}
    >
      {name}
    </button>
  );
}

function TrackHeader({ row }: { row: TrackRow }) {
  const { track, isClosed } = row;
  const { id, name, kind, groupId } = track;
  const isSelected = useSequenceView((state) => state.trackId === id);
  const problem = useTrackProblem(track);
  const Icon = problem ? TriangleAlert : trackIcons[kind];

  function openAddMenu(button: HTMLButtonElement) {
    const entries = addClipMenu(track);
    if (entries.length === 1) void entries[0].run();
    else if (entries.length > 1) openMenuBelow(button, "Add clip", entries);
    else {
      useUi
        .getState()
        .notify(problem ?? "The model of this track has no animations.");
    }
  }

  return (
    <div
      className="row-header"
      data-selected={isSelected || undefined}
      data-grouped={groupId ? true : undefined}
      data-closed={isClosed || undefined}
      onPointerDown={(event) => dragTracks(event, row)}
      onDoubleClick={() => selectObjectOfTrack(id)}
      onContextMenu={contextMenu(name, trackMenu(track))}
    >
      <SmallButton
        label={isClosed ? `Expand ${name}` : `Collapse ${name}`}
        Icon={isClosed ? ChevronRight : ChevronDown}
        onPress={() => toggleClosed(id)}
      />
      <span className="row-icon" data-kind={kind} title={problem ?? undefined}>
        <Icon size={14} aria-hidden="true" />
      </span>
      <Name
        id={id}
        name={name}
        onRename={(text) => renameTrack(id, text)}
        onSelect={() => selectTrack(id)}
      />
      <span className="row-tools">
        <SmallButton label={`Add clip to ${name}`} Icon={Plus} hasMenu onPress={openAddMenu} />
        <Flags tracks={[track]} name={name} />
        <SmallButton
          label={`More actions for ${name}`}
          Icon={EllipsisVertical}
          hasMenu
          onPress={(button) => openMenuBelow(button, name, trackMenu(track))}
        />
      </span>
    </div>
  );
}

function GroupHeader({ row }: { row: GroupRow }) {
  const { group, tracks, isClosed } = row;
  return (
    <div
      className="row-header is-group"
      onPointerDown={(event) => dragTracks(event, row)}
      onContextMenu={contextMenu(group.name, groupMenu(group, tracks))}
    >
      <SmallButton
        label={isClosed ? `Open ${group.name}` : `Close ${group.name}`}
        Icon={isClosed ? ChevronRight : ChevronDown}
        onPress={() => toggleClosed(group.id)}
      />
      <Folder size={14} aria-hidden="true" />
      <Name
        id={tracks[0].id}
        name={group.name}
        onRename={(text) => renameGroup(group.id, text)}
        onSelect={() => toggleClosed(group.id)}
      />
      <span className="row-tools">
        <Flags tracks={tracks} name={group.name} />
        <SmallButton
          label={`More actions for ${group.name}`}
          Icon={EllipsisVertical}
          hasMenu
          onPress={(button) =>
            openMenuBelow(button, group.name, groupMenu(group, tracks))
          }
        />
      </span>
    </div>
  );
}

function RowHeader({ row }: { row: Row }) {
  if (row.type === "track") return <TrackHeader row={row} />;
  if (row.type === "group") return <GroupHeader row={row} />;
  return (
    <div className="row-header">
      <span className="row-icon" data-kind="shot">
        <Clapperboard size={14} aria-hidden="true" />
      </span>
      <span className="track-name">Shots</span>
      <span className="row-tools">
        <SmallButton
          label="New shot at the end"
          Icon={Plus}
          onPress={() => addShot(currentShots().length - 1)}
        />
      </span>
    </div>
  );
}

export default memo(RowHeader);
