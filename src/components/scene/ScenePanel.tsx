import type { KeyboardEvent } from "react";
import { panelMenu } from "../../commands/menus";
import { useLayout, type SceneTab } from "../../store/useLayoutStore";
import { useUi } from "../../store/useUiStore";
import { contextMenu } from "../../utils/contextMenu";
import AddButton from "../controls/AddButton";
import Outliner from "./Outliner";
import ShotList from "./ShotList";

const tabs: { id: SceneTab; label: string }[] = [
  { id: "objects", label: "Objects" },
  { id: "shots", label: "Shots" },
];

export default function ScenePanel() {
  const collapsed = useLayout((state) => state.collapsed.scene);
  const tab = useLayout((state) => state.sceneTab);
  const setTab = useLayout((state) => state.setSceneTab);
  const fullscreen = useUi((state) => state.fullscreen);

  function switchTab(event: KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = tab === "objects" ? "shots" : "objects";
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  }

  return (
    <aside
      id="panel-scene"
      className="panel studio-scene"
      aria-label="Scene"
      inert={collapsed || fullscreen}
      onContextMenu={contextMenu("Panels", panelMenu)}
    >
      <div className="scene-header">
        <div className="tabs" role="tablist" aria-label="Scene panel">
          {tabs.map(({ id, label }) => (
            <button
              key={id}
              id={`tab-${id}`}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-controls="scene-content"
              tabIndex={tab === id ? 0 : -1}
              onClick={() => setTab(id)}
              onKeyDown={switchTab}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "objects" && <AddButton />}
      </div>
      <div
        id="scene-content"
        className="scene-content"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
      >
        {tab === "objects" ? <Outliner /> : <ShotList />}
      </div>
    </aside>
  );
}
