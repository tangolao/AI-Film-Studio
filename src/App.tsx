import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

import Topbar from "./components/layout/Topbar";
import ScenePanel from "./components/scene/ScenePanel";
import Viewport from "./components/viewport/Viewport";
import Inspector from "./components/inspector/Inspector";
import Timeline from "./components/timeline/Timeline";
import ResizeHandle from "./components/layout/ResizeHandle";

import Menu from "./components/overlays/Menu";
import ShortcutsDialog from "./components/overlays/ShortcutsDialog";
import StatusMessage from "./components/overlays/StatusMessage";
import Tooltip from "./components/overlays/Tooltip";

import { useApplyTheme } from "./hooks/useApplyTheme";
import { useResizablePanels } from "./hooks/useResizablePanels";
import { useShortcuts } from "./hooks/useShortcuts";
import { prefersReducedMotion } from "./utils/motion";

import "./App.css";

gsap.registerPlugin(useGSAP);

export default function App() {
  const studioRef = useRef<HTMLElement>(null);

  const { getHandleProps } = useResizablePanels(studioRef);
  useApplyTheme();
  useShortcuts();

  useGSAP(
    () => {
      if (prefersReducedMotion()) {
        return;
      }

      const timeline = gsap.timeline({
        defaults: {
          duration: 0.45,
          ease: "power3.out",
          // Remove inline styles so they cannot affect the finished layout.
          clearProps: "transform,opacity",
        },
      });

      timeline
        .from(".studio-topbar", {
          y: -12,
          opacity: 0,
        })
        .from(
          ".studio-scene",
          {
            x: -16,
            opacity: 0,
          },
          "-=0.35",
        )
        .from(
          ".studio-inspector",
          {
            x: 16,
            opacity: 0,
          },
          "-=0.35",
        )
        .from(
          ".studio-timeline",
          {
            y: 16,
            opacity: 0,
          },
          "-=0.35",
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

      <Menu />
      <ShortcutsDialog />
      <StatusMessage />
      <Tooltip />
    </main>
  );
}
