import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Copy,
  Folder,
  FolderMinus,
  FolderPlus,
  Lock,
  MousePointer2,
  Pencil,
  PersonStanding,
  Play,
  Ruler,
  Trash2,
  Ungroup,
  Video,
  VolumeX,
  Headphones,
  Scaling,
  Bookmark,
} from "lucide-react";
import { setShotCamera } from "../cinema/actions";
import { camerasOf } from "../cinema/changes";
import {
  addAnimation,
  addEnvironmentChange,
  addEvent,
  addLightChange,
  addMarker,
  addMotion,
  addVisibility,
  canAnimate,
  changeMarker,
  deleteMarker,
  deleteTrack,
  duplicateMarker,
  duplicateTrack,
  fitClipToSource,
  goToFrame,
  groupTracksOf,
  moveTrackBy,
  playPart,
  renameGroup,
  renameTrack,
  selectObjectOfTrack,
  setTrackFlag,
  setTrackGroup,
  setTrackObject,
  objectsForTrack,
  toggleTrackFlag,
  ungroup,
} from "../sequence/actions";
import { clipEnd } from "../sequence/evaluate";
import type {
  Clip,
  Marker,
  Track,
  TrackGroup,
} from "../sequence/types";
import { lightProperties, markerCategories } from "../sequence/types";
import { categoryNames, environmentNames } from "../sequence/values";
import { useAssets } from "../store/useAssetStore";
import { useScene } from "../store/useSceneStore";
import { useSequenceView, type RowSize } from "../store/useSequenceView";
import { currentShots } from "../store/useTimelineStore";
import { useUi } from "../store/useUiStore";
import { shotMenu } from "./menus";
import { trackIcons } from "./timelineCommands";
import type { MenuAction, MenuEntry } from "./types";

/* Menus of the timeline. */

async function askName(
  title: string,
  value: string,
  save: (name: string) => void,
) {
  const answer = await useUi.getState().ask({
    title,
    text: "The name is only for you. It does not change the picture.",
    input: { label: "Name", value },
    actions: [{ id: "rename", label: "Rename", isPrimary: true }],
  });
  if (answer) save(answer.text);
}

export const addTrackMenu: MenuEntry[] = [
  "track.add.animation",
  "track.add.motion",
  "track.add.visibility",
  "track.add.light",
  "track.add.environment",
  "track.add.event",
  "separator",
  "marker.add",
];

export const timelineMenu: MenuEntry[] = [
  ...addTrackMenu,
  "separator",
  "clip.paste",
  "clip.selectAll",
  "clip.split",
  "separator",
  "playback.rangeStart",
  "playback.rangeEnd",
  "playback.rangeSelection",
  "playback.rangeClear",
  "separator",
  "timeline.fitDuration",
  "panel.timeline",
  "layout.reset",
];

export const clipMenu: MenuEntry[] = [
  "clip.cut",
  "clip.copy",
  "clip.paste",
  "clip.duplicate",
  "clip.delete",
  "separator",
  "clip.split",
  "clip.trimStart",
  "clip.trimEnd",
  "separator",
  "clip.blend",
  "clip.enabled",
  "separator",
  "timeline.zoomSelection",
  "playback.rangeSelection",
];

/** The menu of one clip, with entries that only fit its kind. */
export function menuOfClip(clip: Clip): MenuEntry[] {
  return [
    {
      label: "Play this clip",
      Icon: Play,
      run: () => playPart(clip.start, clipEnd(clip)),
    },
    ...(clip.kind === "animation"
      ? [
          {
            label: "Fit length to the source",
            Icon: Scaling,
            run: () => fitClipToSource(clip.id),
          },
        ]
      : []),
    "separator",
    ...clipMenu,
  ];
}

/** All animations that an object can play, its own ones first. */
export function animationChoices(track: Track): MenuAction[] {
  const own = useScene.getState().objects[track.objectId ?? ""]?.asset;
  const models = Object.values(useAssets.getState().records).filter(
    (asset) => asset.type === "model" && asset.model.clips.length > 0,
  );
  const seen = new Set<string>();
  return models
    .sort((a, b) => Number(b.id === own?.id) - Number(a.id === own?.id))
    .flatMap((asset) => {
      if (asset.type !== "model" || !canAnimate(track.objectId, asset.id)) {
        return [];
      }
      // A second copy of the same file has the same animations.
      if (seen.has(asset.fileHash)) return [];
      seen.add(asset.fileHash);
      return asset.model.clips.map(({ name }) => ({
        label: asset.id === own?.id ? name || "Clip" : `${name} (${asset.name})`,
        Icon: PersonStanding,
        run: () =>
          void addAnimation(
            track.objectId,
            { assetId: asset.id, clip: name },
            { trackId: track.id },
          ),
      }));
    });
}

const lightLabels = {
  enabled: "Turn on or off",
  intensity: "Change the intensity",
  color: "Change the color",
};

/** What the plus button of a track can add. */
export function addClipMenu(track: Track): MenuAction[] {
  const { id, kind, objectId } = track;
  const Icon = trackIcons[kind];
  if (kind === "environment") {
    return (["exposure", "fogDensity"] as const).map((property) => ({
      label: environmentNames[property],
      Icon,
      run: () => void addEnvironmentChange(property, id),
    }));
  }
  if (kind === "event") {
    return markerCategories.map((category) => ({
      label: categoryNames[category],
      Icon,
      run: () => void addEvent(category, id),
    }));
  }
  if (!objectId || !useScene.getState().objects[objectId]) return [];
  if (kind === "animation") return animationChoices(track);
  if (kind === "light") {
    return lightProperties.map((property) => ({
      label: lightLabels[property],
      Icon,
      run: () => void addLightChange(objectId, property, id),
    }));
  }
  return [
    kind === "motion"
      ? {
          label: "Move from here",
          Icon,
          run: () => void addMotion(objectId, id),
        }
      : {
          label: "Show or hide",
          Icon,
          run: () => void addVisibility(objectId, id),
        },
  ];
}

export function trackMenu(track: Track): MenuEntry[] {
  const { id, name, kind, groupId, objectId } = track;
  const { groups } = useScene.getState().sequence;
  const flag = (
    label: string,
    key: "muted" | "solo" | "locked",
    Icon: MenuAction["Icon"],
  ): MenuAction => ({
    label,
    Icon,
    isActive: () =>
      useScene.getState().sequence.tracks.find((item) => item.id === id)?.[key] ??
      false,
    run: () => toggleTrackFlag(id, key),
  });
  const isOrphan =
    kind !== "environment" &&
    kind !== "event" &&
    !useScene.getState().objects[objectId ?? ""];

  return [
    ...addClipMenu(track),
    "separator",
    {
      label: "Rename",
      Icon: Pencil,
      run: () => askName("Rename track", name, (text) => renameTrack(id, text)),
    },
    { label: "Duplicate track", Icon: Copy, run: () => duplicateTrack(id) },
    { label: "Delete track", Icon: Trash2, run: () => deleteTrack(id) },
    "separator",
    flag("Mute", "muted", VolumeX),
    flag("Solo", "solo", Headphones),
    flag("Lock", "locked", Lock),
    "separator",
    { label: "Move up", Icon: ArrowUp, run: () => moveTrackBy(id, -1) },
    { label: "Move down", Icon: ArrowDown, run: () => moveTrackBy(id, 1) },
    ...(groupId
      ? [
          {
            label: "Take out of the group",
            Icon: FolderMinus,
            run: () => setTrackGroup(id, null),
          },
        ]
      : [
          {
            label: objectId ? "Group tracks of this object" : "New group",
            Icon: FolderPlus,
            run: () => groupTracksOf(id),
          },
          ...groups.map((group) => ({
            label: `Add to ${group.name}`,
            Icon: Folder,
            run: () => setTrackGroup(id, group.id),
          })),
        ]),
    ...(objectId && !isOrphan
      ? [
          "separator" as const,
          {
            label: "Select the object",
            Icon: MousePointer2,
            run: () => selectObjectOfTrack(id),
          },
        ]
      : []),
    ...(isOrphan
      ? [
          "separator" as const,
          ...objectsForTrack(kind)
            .slice(0, 12)
            .map((object) => ({
              label: `Connect with ${object.name}`,
              Icon: MousePointer2,
              run: () => setTrackObject(id, object.id),
            })),
        ]
      : []),
  ];
}

export function groupMenu(group: TrackGroup, tracks: Track[]): MenuEntry[] {
  const ids = tracks.map(({ id }) => id);
  const flag = (
    label: string,
    key: "muted" | "solo" | "locked",
    Icon: MenuAction["Icon"],
  ): MenuAction => {
    const isOn = tracks.every((track) => track[key]);
    return {
      label,
      Icon,
      isActive: () => isOn,
      run: () => setTrackFlag(ids, key, !isOn),
    };
  };
  return [
    {
      label: "Rename",
      Icon: Pencil,
      run: () =>
        askName("Rename group", group.name, (text) => renameGroup(group.id, text)),
    },
    flag("Mute all", "muted", VolumeX),
    flag("Solo all", "solo", Headphones),
    flag("Lock all", "locked", Lock),
    "separator",
    { label: "Ungroup", Icon: Ungroup, run: () => ungroup(group.id) },
  ];
}

export function markerMenu(marker: Marker): MenuEntry[] {
  const { id, name, frame } = marker;
  return [
    { label: "Go to marker", Icon: Bookmark, run: () => goToFrame(frame) },
    {
      label: "Rename",
      Icon: Pencil,
      run: () =>
        askName("Rename marker", name, (text) =>
          changeMarker(id, { name: text.trim().slice(0, 200) }, "Rename"),
        ),
    },
    { label: "Duplicate marker", Icon: Copy, run: () => duplicateMarker(id) },
    { label: "Delete marker", Icon: Trash2, run: () => deleteMarker(id) },
  ];
}

/** The menu of a shot in the timeline, with all cameras. */
export function shotTrackMenu(index: number): MenuEntry[] {
  const shot = currentShots()[index];
  const scene = useScene.getState();
  return [
    ...shotMenu(index),
    "separator",
    ...camerasOf(scene)
      .slice(0, 20)
      .map((id) => ({
        label: `Use ${scene.objects[id].name}`,
        Icon: Video,
        isChoice: true,
        isActive: () => shot.cameraId === id,
        run: () => setShotCamera(shot.id, id),
      })),
  ];
}

export function rulerMenu(frame: number): MenuEntry[] {
  return [
    {
      label: "Add marker here",
      Icon: BookmarkPlus,
      run: () => void addMarker(frame),
    },
    "separator",
    "playback.rangeStart",
    "playback.rangeEnd",
    "playback.rangeClear",
  ];
}

const sizeNames: Record<RowSize, string> = {
  small: "Low rows",
  medium: "Medium rows",
  large: "High rows",
};

export const viewMenu: MenuEntry[] = [
  "timeline.fit",
  "timeline.zoomSelection",
  "timeline.showPlayhead",
  "separator",
  "timeline.follow",
  "timeline.paths",
  "separator",
  ...(["small", "medium", "large"] as const).map((rowSize) => ({
    label: sizeNames[rowSize],
    Icon: Ruler,
    isChoice: true,
    isActive: () => useSequenceView.getState().rowSize === rowSize,
    run: () => useSequenceView.getState().update({ rowSize }),
  })),
];

export const speedMenu: MenuEntry[] = [
  "playback.speed.0.25",
  "playback.speed.0.5",
  "playback.speed.1",
  "playback.speed.1.5",
  "playback.speed.2",
];
