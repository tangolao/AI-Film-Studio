import type { DragEvent } from "react";
import { trackIcons } from "../../commands/timelineCommands";
import {
  addAnimation,
  canAnimate,
  objectForTrack,
  playheadFrame,
} from "../../sequence/actions";
import { CLIP_DRAG_TYPE, draggedClip, setDraggedClip } from "../../sequence/clipDrag";
import { rowAt, type Row } from "../../sequence/rows";
import { snapEdges, snapFrames } from "../../sequence/snap";
import { formatTimecode } from "../../sequence/time";
import type { ObjectId } from "../../scene/types";
import { findAsset } from "../../store/useAssetStore";
import { useScene } from "../../store/useSceneStore";
import { timelineRuntime, useSequenceView } from "../../store/useSequenceView";
import { useUi } from "../../store/useUiStore";
import { ASSET_DRAG_TYPE } from "../../utils/droppedFiles";
import { showFeedback } from "./drag";

const SNAP_PIXELS = 8;

type Target = {
  objectId: ObjectId;
  /** The track under the pointer, or null to make one. */
  trackId: string | null;
  start: number;
  snapFrame: number | null;
};

/** Finds the place for a clip from the library, or null when it cannot go there. */
function findTarget(event: DragEvent, rows: Row[], assetId: string): Target | null {
  const { element, header, head } = timelineRuntime;
  if (!element) return null;
  const box = element.getBoundingClientRect();
  const { zoom, snap } = useSequenceView.getState();
  const place = (event.clientX - box.left + element.scrollLeft - header) / zoom;
  const { change: start, at } = snap
    ? snapEdges(
        [0],
        Math.max(0, place),
        snapFrames(useScene.getState(), playheadFrame()),
        SNAP_PIXELS / zoom,
      )
    : { change: Math.max(0, Math.round(place)), at: null };

  const row = rowAt(rows, event.clientY - box.top + element.scrollTop - head);
  if (row?.type === "shots" || row?.type === "group") return null;
  if (row?.type === "track") {
    const { track } = row;
    if (!track.objectId || !canAnimate(track.objectId, assetId)) return null;
    if (track.kind !== "animation") {
      return { objectId: track.objectId, trackId: null, start, snapFrame: at };
    }
    return track.locked
      ? null
      : { objectId: track.objectId, trackId: track.id, start, snapFrame: at };
  }
  // Below all tracks, the clip goes to the selected object.
  const object = objectForTrack("animation");
  return object && canAnimate(object.id, assetId)
    ? { objectId: object.id, trackId: null, start, snapFrame: at }
    : null;
}

/** Lets the user drop animations and models from the library on the tracks. */
export function useTimelineDrop(rows: Row[]) {
  const isOurs = ({ dataTransfer }: DragEvent) =>
    dataTransfer.types.includes(CLIP_DRAG_TYPE) ||
    dataTransfer.types.includes(ASSET_DRAG_TYPE);

  return {
    onDragOver(event: DragEvent) {
      const dragged = draggedClip();
      if (!isOurs(event) || !dragged) return;
      event.preventDefault();
      event.stopPropagation();
      const target = findTarget(event, rows, dragged.assetId);
      event.dataTransfer.dropEffect = target ? "copy" : "none";
      const { fps } = useScene.getState().sequence;
      showFeedback(
        target
          ? {
              targetId: target.trackId,
              snapFrame: target.snapFrame,
              text: `${dragged.clip ?? "Clip"} at ${formatTimecode(target.start, fps)}`,
            }
          : {
              isInvalid: true,
              text: "Drop it on a track of a model with the same bones",
            },
      );
    },
    onDragLeave(event: DragEvent<HTMLElement>) {
      const next = event.relatedTarget;
      if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
        showFeedback(null);
      }
    },
    onDrop(event: DragEvent) {
      const dragged = draggedClip();
      showFeedback(null);
      if (!isOurs(event) || !dragged) return;
      event.preventDefault();
      event.stopPropagation();
      setDraggedClip(null);
      const target = findTarget(event, rows, dragged.assetId);
      const asset = findAsset(dragged.assetId);
      if (!target || asset?.type !== "model") return;
      const options = {
        start: target.start,
        trackId: target.trackId ?? undefined,
      };
      const { clips } = asset.model;
      const add = (clip: string) =>
        void addAnimation(
          target.objectId,
          { assetId: dragged.assetId, clip },
          options,
        );
      if (dragged.clip !== null) add(dragged.clip);
      else if (clips.length === 1) add(clips[0].name);
      else {
        useUi.getState().openMenu({
          label: `Animations of ${asset.name}`,
          x: event.clientX,
          y: event.clientY,
          entries: clips.map(({ name }) => ({
            label: name || "Clip",
            Icon: trackIcons.animation,
            run: () => add(name),
          })),
        });
      }
    },
  };
}
