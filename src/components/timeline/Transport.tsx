import type { KeyboardEvent } from "react";
import { ChevronDown, Gauge, Plus, Rows3 } from "lucide-react";
import type { MenuEntry } from "../../commands/types";
import { addTrackMenu, speedMenu, viewMenu } from "../../commands/timelineMenus";
import { goToFrame } from "../../sequence/actions";
import {
  filmFrames,
  formatTimecode,
  frameAt,
  parseTimecode,
} from "../../sequence/time";
import { usePlayback } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { useTimeline } from "../../store/useTimelineStore";
import { openMenuBelow } from "../../utils/contextMenu";
import CommandButton from "../controls/CommandButton";
import TextField from "../controls/TextField";
import PlayButton from "./PlayButton";

/** After Enter, Space and the arrows belong to the playhead again. */
function leaveWithEnter({ key, target }: KeyboardEvent) {
  if (key === "Enter" && target instanceof HTMLInputElement) target.blur();
}

function MenuButton({
  label,
  text,
  Icon,
  entries,
}: {
  label: string;
  text?: string;
  Icon: typeof Plus;
  entries: MenuEntry[];
}) {
  return (
    <button
      type="button"
      className="button"
      aria-label={label}
      aria-haspopup="menu"
      data-tooltip={label}
      onClick={(event) => openMenuBelow(event.currentTarget, label, entries)}
    >
      <Icon size={16} aria-hidden="true" />
      {text && <span>{text}</span>}
      <ChevronDown size={12} aria-hidden="true" />
    </button>
  );
}

/** The playhead as a timecode and as a frame. Both can be typed. */
function Clock() {
  const fps = useScene((state) => state.sequence.fps);
  const length = useScene(filmFrames);
  const frame = usePlayback((state) => frameAt(state.time, fps));
  const read = (text: string) => parseTimecode(text, fps);

  return (
    <div className="timecode" role="group" aria-label="Time" onKeyUp={leaveWithEnter}>
      <TextField
        label="Timecode: hours, minutes, seconds, frames"
        value={formatTimecode(frame, fps)}
        isValid={(text) => read(text) !== null}
        onCommit={(text) => goToFrame(read(text) ?? frame)}
      />
      <span className="timecode-length">/ {formatTimecode(length, fps)}</span>
      <TextField
        label="Frame"
        value={String(frame)}
        isValid={(text) => /^\s*\d+\s*$/.test(text)}
        onCommit={(text) => goToFrame(Number(text))}
      />
      <span className="timecode-rate">{fps} fps</span>
    </div>
  );
}

export default function Transport() {
  const speed = useTimeline((state) => state.playbackSpeed);

  return (
    <div className="transport">
      <div className="button-group" role="group" aria-label="Timeline tools">
        <MenuButton label="Add track or clip" text="Add" Icon={Plus} entries={addTrackMenu} />
        <CommandButton id="marker.add" />
        <CommandButton id="clip.split" />
        <CommandButton id="timeline.snap" />
      </div>
      <div className="button-group" role="group" aria-label="Playback">
        <CommandButton id="playback.start" />
        <CommandButton id="playback.previousShot" />
        <CommandButton id="playback.stepBack" />
        <CommandButton id="playback.stop" />
        <PlayButton />
        <CommandButton id="playback.stepForward" />
        <CommandButton id="playback.nextShot" />
        <CommandButton id="playback.end" />
        <CommandButton id="playback.loop" />
        <MenuButton
          label="Playback speed"
          text={`${speed}x`}
          Icon={Gauge}
          entries={speedMenu}
        />
      </div>
      <Clock />
      <div className="button-group" role="group" aria-label="Timeline view">
        <CommandButton id="timeline.zoomOut" />
        <CommandButton id="timeline.zoomIn" />
        <CommandButton id="timeline.fit" />
        <MenuButton label="Timeline view" Icon={Rows3} entries={viewMenu} />
      </div>
    </div>
  );
}
