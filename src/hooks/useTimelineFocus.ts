import { useEffect } from "react";
import { useEditor } from "../store/useEditorStore";
import { useSequenceView } from "../store/useSequenceView";

/** Panels where a click means that the user leaves the timeline. */
const OTHER_PANELS = "#panel-scene, #panel-inspector, .studio-viewport";

/**
 * Remembers if the user works in the timeline, so Delete, copy, and other
 * shared shortcuts change clips there and objects everywhere else.
 */
export function useTimelineFocus() {
  useEffect(() => {
    function handle({ target }: Event) {
      if (!(target instanceof Element)) return;
      const { hasFocus, update } = useSequenceView.getState();
      let next = hasFocus;
      if (target.closest("#panel-timeline")) next = true;
      else if (target.closest(OTHER_PANELS)) {
        // The settings of a clip still belong to the timeline.
        const isTimelineTab =
          useEditor.getState().inspectorTab === "timeline" &&
          target.closest("#inspector-content") !== null;
        if (!isTimelineTab) next = false;
      }
      // Menus and dialogs do not change it.
      if (next !== hasFocus) update({ hasFocus: next });
    }
    window.addEventListener("pointerdown", handle, true);
    window.addEventListener("focusin", handle);
    return () => {
      window.removeEventListener("pointerdown", handle, true);
      window.removeEventListener("focusin", handle);
    };
  }, []);
}
