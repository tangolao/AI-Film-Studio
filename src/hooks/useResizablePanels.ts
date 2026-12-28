import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";
import gsap from "gsap";
import { useLayout } from "../store/useLayoutStore";
import { prefersReducedMotion } from "../utils/motion";
import {
  clampSize,
  fitSizes,
  maxPanelSize,
  panelIds,
  panelLimits,
  type PanelFlags,
  type PanelId,
  type PanelSizes,
} from "../utils/workspaceLayout";

const KEY_STEP = 16;

function readWindowSize() {
  return { width: window.innerWidth, height: window.innerHeight };
}

function useWindowSize() {
  const [size, setSize] = useState(readWindowSize);

  useEffect(() => {
    const update = () => setSize(readWindowSize());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return size;
}

/**
 * Controls the workspace grid through CSS variables on the root element:
 * `--<panel>-size` is the full panel size and `--<panel>-track` is the visible
 * grid space, which goes to zero when the panel is collapsed.
 *
 * Dragging and GSAP write the variables directly, so React does not render on
 * every frame. The store is updated once, when a drag ends.
 */
export function useResizablePanels(rootRef: RefObject<HTMLElement | null>) {
  const saved = useLayout((state) => state.sizes);
  const collapsed = useLayout((state) => state.collapsed);
  const setSize = useLayout((state) => state.setSize);
  const windowSize = useWindowSize();

  const sizes = fitSizes(saved, collapsed, windowSize);
  const { scene, inspector, timeline } = sizes;

  // The space on screen now, and the space each panel is moving to.
  const tracks = useRef<PanelSizes | null>(null);
  const targets = useRef<PanelSizes | null>(null);
  const lastCollapsed = useRef<PanelFlags>(collapsed);

  function writeVariable(panel: PanelId, name: "size" | "track", px: number) {
    rootRef.current?.style.setProperty(`--${panel}-${name}`, `${px}px`);
  }

  useLayoutEffect(() => {
    const next: PanelSizes = {
      scene: collapsed.scene ? 0 : scene,
      inspector: collapsed.inspector ? 0 : inspector,
      timeline: collapsed.timeline ? 0 : timeline,
    };
    const full: PanelSizes = { scene, inspector, timeline };

    const animate =
      lastCollapsed.current !== collapsed &&
      !prefersReducedMotion();
    lastCollapsed.current = collapsed;

    const current = (tracks.current ??= { ...next });

    for (const panel of panelIds) {
      writeVariable(panel, "size", full[panel]);

      const isMoving = targets.current?.[panel] === next[panel];
      if (isMoving) continue;

      gsap.killTweensOf(current, panel);

      if (animate) {
        gsap.to(current, {
          [panel]: next[panel],
          duration: 0.3,
          ease: "power2.inOut",
          onUpdate: () => writeVariable(panel, "track", current[panel]),
        });
      } else {
        current[panel] = next[panel];
        writeVariable(panel, "track", next[panel]);
      }
    }

    targets.current = next;
  });

  useEffect(
    () => () => {
      // Stop panel animations and write fresh values if the hook mounts again.
      if (tracks.current) gsap.killTweensOf(tracks.current);
      tracks.current = null;
      targets.current = null;
    },
    [],
  );

  function getHandleProps(panel: PanelId) {
    const isRow = panel === "timeline";
    const max = maxPanelSize(panel, sizes, collapsed, windowSize);

    function startResize(event: PointerEvent<HTMLDivElement>) {
      if (event.button !== 0 || !event.isPrimary) return;
      event.preventDefault();

      const handle = event.currentTarget;
      const pointerId = event.pointerId;
      const start = isRow ? event.clientY : event.clientX;
      // The scene panel grows to the right. The other two grow the other way.
      const direction = panel === "scene" ? 1 : -1;
      const initialSize = sizes[panel];
      let size = initialSize;

      function move(moveEvent: globalThis.PointerEvent) {
        if (moveEvent.pointerId !== pointerId) return;
        const position = isRow ? moveEvent.clientY : moveEvent.clientX;
        size = clampSize(
          panel,
          initialSize + (position - start) * direction,
          max,
        );

        if (tracks.current && targets.current) {
          gsap.killTweensOf(tracks.current, panel);
          tracks.current[panel] = size;
          targets.current[panel] = size;
        }
        writeVariable(panel, "size", size);
        writeVariable(panel, "track", size);
      }

      // This event also covers pointerup, pointercancel, and a lost window.
      function stop(stopEvent: globalThis.PointerEvent) {
        if (stopEvent.pointerId !== pointerId) return;
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("lostpointercapture", stop);
        if (size !== initialSize) setSize(panel, size);
      }

      handle.focus({ preventScroll: true });
      handle.setPointerCapture(pointerId);
      handle.addEventListener("pointermove", move);
      handle.addEventListener("lostpointercapture", stop);
    }

    function resizeWithKeys(event: KeyboardEvent<HTMLDivElement>) {
      const step = event.shiftKey ? KEY_STEP * 3 : KEY_STEP;
      const keys: Record<string, number> = {
        [panel === "scene" ? "ArrowRight" : isRow ? "ArrowUp" : "ArrowLeft"]:
          sizes[panel] + step,
        [panel === "scene" ? "ArrowLeft" : isRow ? "ArrowDown" : "ArrowRight"]:
          sizes[panel] - step,
        Home: panelLimits[panel].min,
        End: max,
      };
      const size = keys[event.key];
      if (size === undefined) return;

      event.preventDefault();
      setSize(panel, clampSize(panel, size, max));
    }

    return {
      size: sizes[panel],
      min: panelLimits[panel].min,
      max,
      onPointerDown: startResize,
      onKeyDown: resizeWithKeys,
      onDoubleClick: () => setSize(panel, panelLimits[panel].initial),
    };
  }

  return { getHandleProps };
}
