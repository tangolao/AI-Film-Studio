/*
 * Animations that the user drags from the library into the timeline. Browsers
 * hide the data of a drag until the drop, but the timeline has to show at once
 * which tracks can take the clip, so it is also kept here.
 */

export const CLIP_DRAG_TYPE = "application/x-ai-film-studio-clip";

/** A model without a clip name has several, and the user picks one later. */
export type DraggedClip = { assetId: string; clip: string | null };

let dragged: DraggedClip | null = null;

export const draggedClip = () => dragged;

export function setDraggedClip(next: DraggedClip | null) {
  dragged = next;
}
