import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { filmFrames, framePosition } from "../../sequence/time";
import { fitTimeline } from "../../sequence/view";
import { usePlayback } from "../../store/usePlaybackStore";
import { useProject } from "../../store/useProjectStore";
import { useScene } from "../../store/useSceneStore";
import { timelineRuntime, useSequenceView } from "../../store/useSequenceView";

/** The view changes in steps, so scrolling does not render every pixel. */
const CHUNK = 200;
const HEADER = { wide: 250, narrow: 138 };
export const HEAD_HEIGHT = 46;

const down = (value: number) => Math.floor(value / CHUNK) * CHUNK;
const up = (value: number) => Math.ceil(value / CHUNK) * CHUNK;

export type TimelineWindow = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/** Watches which part of the timeline is on the screen. */
export function useTimelineView() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);
  const [view, setView] = useState<TimelineWindow>({
    left: 0,
    right: 1600,
    top: 0,
    bottom: 800,
  });
  const header = width < 620 ? HEADER.narrow : HEADER.wide;

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    function read() {
      if (!element) return;
      const { scrollLeft, scrollTop, clientWidth, clientHeight } = element;
      setWidth(clientWidth);
      const next = {
        left: down(scrollLeft) - CHUNK,
        right: up(scrollLeft + clientWidth) + CHUNK,
        top: down(scrollTop) - CHUNK,
        bottom: up(scrollTop + clientHeight) + CHUNK,
      };
      setView((old) =>
        old.left === next.left &&
        old.right === next.right &&
        old.top === next.top &&
        old.bottom === next.bottom
          ? old
          : next,
      );
    }

    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    element.addEventListener("scroll", read, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", read);
    };
  }, []);

  useLayoutEffect(() => {
    timelineRuntime.element = ref.current;
    timelineRuntime.header = header;
    timelineRuntime.head = HEAD_HEIGHT;
    timelineRuntime.width = () => (ref.current?.clientWidth ?? 800) - header;
    timelineRuntime.scrollTo = (frame, place = "start") => {
      const element = ref.current;
      if (!element) return;
      const { zoom } = useSequenceView.getState();
      const space = place === "center" ? timelineRuntime.width() / 2 : 12;
      element.scrollLeft = Math.max(0, frame * zoom - space);
    };
    return () => {
      timelineRuntime.element = null;
      timelineRuntime.scrollTo = null;
    };
  }, [header]);

  // A new project starts with the whole film on the screen.
  const projectId = useProject((state) => state.id);
  useEffect(() => {
    const timer = requestAnimationFrame(fitTimeline);
    return () => cancelAnimationFrame(timer);
  }, [projectId]);

  return { ref, view, header };
}

/**
 * Moves the playhead without rendering React, because it changes on every frame
 * of the playback. It also scrolls along when the user wants that.
 */
export function usePlayhead() {
  const line = useRef<HTMLDivElement>(null);
  const grip = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    let last = -1;

    function show() {
      const { zoom, follow, drag } = useSequenceView.getState();
      const { fps } = useScene.getState().sequence;
      const { time } = usePlayback.getState();
      const x = framePosition(time, fps) * zoom;
      const place = `translateX(${x}px)`;
      if (line.current) line.current.style.transform = place;
      if (grip.current) grip.current.style.transform = place;

      const hasMoved = time !== last;
      last = time;
      const { element, scrollTo, width } = timelineRuntime;
      if (!element || !hasMoved || !follow || drag) return;
      const isVisible =
        x >= element.scrollLeft && x <= element.scrollLeft + width() - 4;
      if (!isVisible) scrollTo?.(x / zoom, "start");
    }

    show();
    const stops = [
      usePlayback.subscribe(show),
      useSequenceView.subscribe(show),
      useScene.subscribe(show),
    ];
    return () => stops.forEach((stop) => stop());
  }, []);

  return { line, grip };
}

export const useFilmLength = () => useScene(filmFrames);
