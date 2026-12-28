import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

import Topbar from "./components/layout/Topbar";
import ScenePanel from "./components/scene/ScenePanel";
import Viewport from "./components/viewport/Viewport";
import Inspector from "./components/inspector/Inspector";
import Timeline from "./components/timeline/Timeline";
import ResizeHandle from "./components/layout/ResizeHandle";

import { useResizablePanels } from "./hooks/useResizablePanels";

import "./App.css";

gsap.registerPlugin(useGSAP);

export default function App() {
  const studioRef = useRef<HTMLElement>(null);

  const { getHandleProps } = useResizablePanels(studioRef);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
      }

      const timeline = gsap.timeline({
        defaults: {
          duration: 0.6,
          ease: "power3.out",
          // Remove inline styles so they cannot affect the finished layout.
          clearProps: "transform,opacity",
        },
      });

      timeline
        .from(".studio-topbar", {
          y: -20,
          opacity: 0,
        })
        .from(
          ".studio-scene",
          {
            x: -25,
            opacity: 0,
          },
          "-=0.4",
        )
        .from(
          ".studio-inspector",
          {
            x: 25,
            opacity: 0,
          },
          "-=0.5",
        )
        .from(
          ".studio-timeline",
          {
            y: 25,
            opacity: 0,
          },
          "-=0.4",
        );
    },
    { scope: studioRef },
  );

  return (
    <main ref={studioRef} className="studio resizable-studio">
      <Topbar />

      <ScenePanel />

      <ResizeHandle
        panel="scene"
        label="Resize sequence panel"
        {...getHandleProps("scene")}
      />

      <Viewport />

      <ResizeHandle
        panel="inspector"
        label="Resize inspector panel"
        {...getHandleProps("inspector")}
      />

      <Inspector />

      <ResizeHandle
        panel="timeline"
        label="Resize timeline panel"
        {...getHandleProps("timeline")}
      />

      <Timeline />
    </main>
  );
}
