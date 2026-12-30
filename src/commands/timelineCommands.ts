import {
  ArrowRightToLine,
  Blend,
  Bookmark,
  BookmarkPlus,
  Boxes,
  BringToFront,
  ChevronLast,
  ChevronsLeft,
  ChevronsRight,
  CircleOff,
  ClipboardPaste,
  Copy,
  Eye,
  Gauge,
  Lightbulb,
  ListChecks,
  LocateFixed,
  Magnet,
  Maximize2,
  PersonStanding,
  Repeat,
  RotateCcw,
  Route,
  Scissors,
  Square,
  SquareDashedMousePointer,
  SquareSplitHorizontal,
  StickyNote,
  SunMedium,
  Trash2,
  ArrowLeftToLine,
  TextSelect,
  X,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react";
import {
  addEnvironmentChange,
  addEvent,
  addLightChange,
  addMarker,
  addMotion,
  addTrack,
  addVisibility,
  canSplit,
  clearTimelineSelection,
  copyClips,
  crossfade,
  cutClips,
  deleteTimelineSelection,
  duplicateClips,
  editableClips,
  fitDurationToClips,
  goToClipEdge,
  goToMarker,
  hasClipboard,
  nudgeClips,
  objectForTrack,
  pasteClips,
  selectAllClips,
  selectedClips,
  setRange,
  setRangeEdge,
  setRangeToSelection,
  splitAtPlayhead,
  toggleClipsEnabled,
  trimToPlayhead,
} from "../sequence/actions";
import { contentEnd } from "../sequence/operations";
import type { TrackKind } from "../sequence/types";
import { trackNames } from "../sequence/values";
import { fitTimeline, revealPlayhead, zoomBy, zoomToClips } from "../sequence/view";
import { useScene } from "../store/useSceneStore";
import { useSequenceView } from "../store/useSequenceView";
import { useTimeline } from "../store/useTimelineStore";
import { goToEnd, restartPlayback, stopPlayback } from "../utils/playback";
import type { Command, TimelineCommandId } from "./types";

const hasFocus = () => useSequenceView.getState().hasFocus;
function hasSelection() {
  const { clipIds, trackId, markerId, shotId } = useSequenceView.getState();
  return clipIds.length > 0 || Boolean(trackId ?? markerId ?? shotId);
}
const hasNoClips = () => selectedClips().length === 0;
const cannotEdit = () => editableClips().length === 0;
const sequence = () => useScene.getState().sequence;

export const playbackSpeeds = [0.25, 0.5, 1, 1.5, 2] as const;

export const trackIcons: Record<TrackKind, LucideIcon> = {
  animation: PersonStanding,
  motion: Route,
  visibility: Eye,
  light: Lightbulb,
  environment: SunMedium,
  event: StickyNote,
};

const speedCommands = Object.fromEntries(
  playbackSpeeds.map((speed): [string, Command] => [
    `playback.speed.${speed}`,
    {
      label: `${speed}x`,
      group: "Playback",
      Icon: Gauge,
      run: () => useTimeline.getState().setPlaybackSpeed(speed),
      isActive: () => useTimeline.getState().playbackSpeed === speed,
      isChoice: true,
    },
  ]),
) as Record<`playback.speed.${(typeof playbackSpeeds)[number]}`, Command>;

/** A new clip on the selected object, or only an empty track. */
function addFirstClip(kind: TrackKind) {
  const object = objectForTrack(kind);
  if (kind === "environment") addEnvironmentChange("exposure");
  else if (kind === "event") addEvent();
  else if (kind === "animation" || !object) addTrack(kind);
  else if (kind === "motion") addMotion(object.id);
  else if (kind === "visibility") addVisibility(object.id);
  else addLightChange(object.id, "intensity");
}

const trackLabels: Record<TrackKind, string> = {
  animation: "Animation track",
  motion: "Move the selected object",
  visibility: "Show or hide the selected object",
  light: "Change the selected light",
  environment: "Change the exposure",
  event: "Note",
};

const trackCommands = Object.fromEntries(
  (Object.keys(trackNames) as TrackKind[]).map((kind): [string, Command] => [
    `track.add.${kind}`,
    {
      label: trackLabels[kind],
      group: "Timeline",
      Icon: trackIcons[kind],
      run: () => addFirstClip(kind),
      isDisabled: () =>
        kind !== "environment" &&
        kind !== "event" &&
        objectForTrack(kind) === null,
    },
  ]),
) as Record<`track.add.${TrackKind}`, Command>;

/**
 * Commands of the timeline. Those with a shortcut that another command also has
 * only answer after a click in the timeline, and then they come first.
 */
export const timelineCommands: Record<TimelineCommandId, Command> = {
  "clip.delete": {
    label: "Delete from timeline",
    group: "Timeline",
    Icon: Trash2,
    shortcuts: [{ key: "Delete" }, { key: "Backspace" }],
    run: deleteTimelineSelection,
    isAvailable: hasFocus,
    isDisabled: () => !hasSelection(),
  },
  "clip.duplicate": {
    label: "Duplicate clips",
    group: "Timeline",
    Icon: Copy,
    shortcuts: [{ key: "D", mod: true }],
    run: duplicateClips,
    isAvailable: hasFocus,
    isDisabled: cannotEdit,
  },
  "clip.copy": {
    label: "Copy clips",
    group: "Timeline",
    Icon: Copy,
    shortcuts: [{ key: "C", mod: true }],
    run: copyClips,
    isAvailable: hasFocus,
    isDisabled: hasNoClips,
  },
  "clip.cut": {
    label: "Cut clips",
    group: "Timeline",
    Icon: Scissors,
    shortcuts: [{ key: "X", mod: true }],
    run: cutClips,
    isAvailable: hasFocus,
    isDisabled: cannotEdit,
  },
  "clip.paste": {
    label: "Paste at playhead",
    group: "Timeline",
    Icon: ClipboardPaste,
    shortcuts: [{ key: "V", mod: true }],
    run: pasteClips,
    isAvailable: hasFocus,
    isDisabled: () => !hasClipboard(),
  },
  "clip.selectAll": {
    label: "Select all clips",
    group: "Timeline",
    Icon: ListChecks,
    shortcuts: [{ key: "A", mod: true }, { key: "A" }],
    run: selectAllClips,
    isAvailable: hasFocus,
  },
  "clip.deselect": {
    label: "Deselect clips",
    group: "Timeline",
    Icon: SquareDashedMousePointer,
    shortcuts: [{ key: "Escape" }],
    run: clearTimelineSelection,
    // Without a selection here, Escape belongs to the scene.
    isAvailable: () => hasFocus() && hasSelection(),
  },
  "clip.split": {
    label: "Split at playhead",
    group: "Timeline",
    Icon: SquareSplitHorizontal,
    shortcuts: [{ key: "X" }],
    run: splitAtPlayhead,
    isDisabled: () => !canSplit(),
  },
  "clip.trimStart": {
    label: "Trim start to playhead",
    group: "Timeline",
    Icon: ArrowLeftToLine,
    shortcuts: [{ key: "Q", shift: true }],
    run: () => trimToPlayhead("start"),
    isDisabled: () => !canSplit(),
  },
  "clip.trimEnd": {
    label: "Trim end to playhead",
    group: "Timeline",
    Icon: ArrowRightToLine,
    shortcuts: [{ key: "W", shift: true }],
    run: () => trimToPlayhead("end"),
    isDisabled: () => !canSplit(),
  },
  "clip.nudgeLeft": {
    label: "Move clips one frame earlier",
    group: "Timeline",
    Icon: ChevronsLeft,
    shortcuts: [{ key: "<" }],
    repeats: true,
    run: () => nudgeClips(-1),
    isDisabled: cannotEdit,
  },
  "clip.nudgeRight": {
    label: "Move clips one frame later",
    group: "Timeline",
    Icon: ChevronsRight,
    shortcuts: [{ key: ">" }],
    repeats: true,
    run: () => nudgeClips(1),
    isDisabled: cannotEdit,
  },
  "clip.blend": {
    label: "Blend from the clip before",
    group: "Timeline",
    Icon: Blend,
    run: () => crossfade(),
    isDisabled: () =>
      !editableClips().some(({ clip }) => clip.kind === "animation"),
  },
  "clip.enabled": {
    label: "Clip is on",
    group: "Timeline",
    Icon: CircleOff,
    run: toggleClipsEnabled,
    isActive: () => selectedClips().at(-1)?.clip.enabled ?? false,
    isDisabled: cannotEdit,
  },
  ...trackCommands,
  "marker.add": {
    label: "Add marker",
    group: "Timeline",
    Icon: BookmarkPlus,
    shortcuts: [{ key: "M", shift: true }],
    run: () => void addMarker(),
  },
  "timeline.snap": {
    label: "Snap clips",
    group: "Timeline",
    Icon: Magnet,
    shortcuts: [{ key: "S", shift: true }],
    run: () => {
      const { snap, update } = useSequenceView.getState();
      update({ snap: !snap });
    },
    isActive: () => useSequenceView.getState().snap,
  },
  "timeline.follow": {
    label: "Follow playhead",
    group: "Timeline",
    Icon: LocateFixed,
    run: () => {
      const { follow, update } = useSequenceView.getState();
      update({ follow: !follow });
    },
    isActive: () => useSequenceView.getState().follow,
  },
  "timeline.paths": {
    label: "Motion paths",
    group: "View",
    Icon: Route,
    run: () => {
      const { showPaths, update } = useSequenceView.getState();
      update({ showPaths: !showPaths });
    },
    isActive: () => useSequenceView.getState().showPaths,
  },
  "timeline.zoomIn": {
    label: "Zoom in",
    group: "Timeline",
    Icon: ZoomIn,
    shortcuts: [{ key: "=" }, { key: "+" }],
    repeats: true,
    run: () => zoomBy(1.5),
  },
  "timeline.zoomOut": {
    label: "Zoom out",
    group: "Timeline",
    Icon: ZoomOut,
    shortcuts: [{ key: "-" }],
    repeats: true,
    run: () => zoomBy(1 / 1.5),
  },
  "timeline.fit": {
    label: "Fit film to width",
    group: "Timeline",
    Icon: Maximize2,
    shortcuts: [{ key: "Z", shift: true }],
    run: fitTimeline,
  },
  "timeline.zoomSelection": {
    label: "Zoom to selected clips",
    group: "Timeline",
    Icon: TextSelect,
    run: zoomToClips,
    isDisabled: hasNoClips,
  },
  "timeline.showPlayhead": {
    label: "Scroll to playhead",
    group: "Timeline",
    Icon: LocateFixed,
    run: () => revealPlayhead(true),
  },
  "timeline.fitDuration": {
    label: "End the film after the last clip",
    group: "Timeline",
    Icon: BringToFront,
    run: fitDurationToClips,
    isDisabled: () => contentEnd(sequence()) === 0,
  },
  "playback.stop": {
    label: "Stop",
    group: "Playback",
    Icon: Square,
    run: stopPlayback,
  },
  "playback.restart": {
    label: "Play from the start",
    group: "Playback",
    Icon: RotateCcw,
    run: restartPlayback,
  },
  "playback.end": {
    label: "Go to end",
    group: "Playback",
    Icon: ChevronLast,
    shortcuts: [{ key: "End" }],
    run: goToEnd,
  },
  "playback.loop": {
    label: "Loop",
    group: "Playback",
    Icon: Repeat,
    run: () => {
      const { loop, setLoop } = useTimeline.getState();
      setLoop(!loop);
    },
    isActive: () => useTimeline.getState().loop,
  },
  "playback.previousMarker": {
    label: "Previous marker",
    group: "Playback",
    Icon: Bookmark,
    shortcuts: [{ key: "{" }],
    run: () => goToMarker(-1),
    isDisabled: () => sequence().markers.length === 0,
  },
  "playback.nextMarker": {
    label: "Next marker",
    group: "Playback",
    Icon: Bookmark,
    shortcuts: [{ key: "}" }],
    run: () => goToMarker(1),
    isDisabled: () => sequence().markers.length === 0,
  },
  "playback.previousEdge": {
    label: "Previous clip edge",
    group: "Playback",
    Icon: ArrowLeftToLine,
    shortcuts: [{ key: "[" }],
    run: () => goToClipEdge(-1),
  },
  "playback.nextEdge": {
    label: "Next clip edge",
    group: "Playback",
    Icon: ArrowRightToLine,
    shortcuts: [{ key: "]" }],
    run: () => goToClipEdge(1),
  },
  "playback.rangeStart": {
    label: "Start the range here",
    group: "Playback",
    Icon: ArrowRightToLine,
    run: () => setRangeEdge("start"),
  },
  "playback.rangeEnd": {
    label: "End the range here",
    group: "Playback",
    Icon: ArrowLeftToLine,
    run: () => setRangeEdge("end"),
  },
  "playback.rangeSelection": {
    label: "Use selected clips as range",
    group: "Playback",
    Icon: Boxes,
    run: setRangeToSelection,
    isDisabled: hasNoClips,
  },
  "playback.rangeClear": {
    label: "Play the whole film",
    group: "Playback",
    Icon: X,
    run: () => setRange(null),
    isDisabled: () => sequence().range === null,
  },
  ...speedCommands,
};
