import type { KeyboardEvent } from "react";
import { panelMenu } from "../../commands/menus";
import { setEnvironment } from "../../scene/actions";
import { useLayout } from "../../store/useLayoutStore";
import {
  inspectorTabs,
  useEditor,
  type InspectorTab,
} from "../../store/useEditorStore";
import { useScene } from "../../store/useSceneStore";
import { useTimeline } from "../../store/useTimelineStore";
import { useUi } from "../../store/useUiStore";
import { contextMenu } from "../../utils/contextMenu";
import CommandButton from "../controls/CommandButton";
import Slider from "../controls/Slider";
import MaterialSection from "./MaterialSection";
import ObjectSection from "./ObjectSection";

function SceneSection() {
  const { altitude, sunlight } = useScene((state) => state.environment);
  const speed = useTimeline((state) => state.playbackSpeed);
  const setSpeed = useTimeline((state) => state.setPlaybackSpeed);

  return (
    <section className="inspector-section" aria-labelledby="settings-title">
      <h3 id="settings-title">Scene</h3>
      <Slider
        label="Altitude"
        value={altitude}
        min={0.6}
        max={2}
        step={0.1}
        digits={1}
        onChange={(value) => setEnvironment({ altitude: value })}
      />
      <Slider
        label="Playback speed"
        value={speed}
        min={0.2}
        max={2}
        step={0.1}
        digits={1}
        onChange={setSpeed}
      />
      <Slider
        label="Sunlight"
        value={sunlight}
        min={0}
        max={6}
        step={0.1}
        digits={1}
        onChange={(value) => setEnvironment({ sunlight: value })}
      />
    </section>
  );
}

function ObjectTab() {
  return (
    <>
      <ObjectSection />
      <SceneSection />
      <section className="inspector-section" aria-labelledby="camera-title">
        <h3 id="camera-title">Camera</h3>
        <div className="button-row">
          <CommandButton id="camera.reset" text="Reset camera" />
        </div>
        <p className="hint" lang="th">
          ลากเพื่อหมุนกล้อง
          <br />
          เลื่อนสองนิ้วเพื่อซูม
          <br />
          คลิกขวาแล้วลากเพื่อแพน
        </p>
      </section>
    </>
  );
}

const tabLabels: Record<InspectorTab, string> = {
  object: "Object",
  material: "Material",
};

export default function Inspector() {
  const tab = useEditor((state) => state.inspectorTab);
  const update = useEditor((state) => state.update);
  const collapsed = useLayout((state) => state.collapsed.inspector);
  const fullscreen = useUi((state) => state.fullscreen);

  function switchTab(event: KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = tab === "object" ? "material" : "object";
    update({ inspectorTab: next });
    document.getElementById(`inspector-${next}`)?.focus();
  }

  return (
    <aside
      id="panel-inspector"
      className="panel studio-inspector"
      aria-labelledby="inspector-title"
      inert={collapsed || fullscreen}
      onContextMenu={contextMenu("Panels", panelMenu)}
    >
      <h2 id="inspector-title">Inspector</h2>
      <div className="tabs" role="tablist" aria-label="Inspector">
        {inspectorTabs.map((id) => (
          <button
            key={id}
            id={`inspector-${id}`}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls="inspector-content"
            tabIndex={tab === id ? 0 : -1}
            onClick={() => update({ inspectorTab: id })}
            onKeyDown={switchTab}
          >
            {tabLabels[id]}
          </button>
        ))}
      </div>
      <div
        id="inspector-content"
        role="tabpanel"
        aria-labelledby={`inspector-${tab}`}
      >
        {tab === "material" ? <MaterialSection /> : <ObjectTab />}
      </div>
    </aside>
  );
}
