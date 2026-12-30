import { useEffect, type RefObject } from "react";
import { limitZoom } from "../../sequence/view";
import { timelineRuntime, useSequenceView } from "../../store/useSequenceView";

/**
 * Zooms with Ctrl or Command and the wheel, or with a pinch on a trackpad. The
 * frame under the pointer stays in its place.
 */
export function useWheelZoom(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    function handleWheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      if (!element) return;
      const { zoom, update } = useSequenceView.getState();
      const x =
        event.clientX -
        element.getBoundingClientRect().left -
        timelineRuntime.header;
      const frame = (x + element.scrollLeft) / zoom;
      const next = limitZoom(zoom * Math.exp(-event.deltaY * 0.01));
      update({ zoom: next });
      requestAnimationFrame(() => {
        element.scrollLeft = Math.max(0, frame * next - x);
      });
    }

    // React cannot stop the page zoom, because its listener is passive.
    element.addEventListener("wheel", handleWheel, { passive: false });
    return () => element.removeEventListener("wheel", handleWheel);
  }, [ref]);
}
