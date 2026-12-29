import type { KeyboardEvent, ReactNode } from "react";
import { panelMenu } from "../../commands/menus";
import { sceneTabs, useLayout, type SceneTab } from "../../store/useLayoutStore";
import { useUi } from "../../store/useUiStore";
import { contextMenu } from "../../utils/contextMenu";
import AssetPanel from "../assets/AssetPanel";
import FilmPanel from "./FilmPanel";
import HistoryPanel from "./HistoryPanel";
import Outliner from "./Outliner";

const tabLabels: Record<SceneTab, string> = {
  objects: "Objects",
  assets: "Assets",
  shots: "Shots",
  history: "History",
};

const tabContent: Record<SceneTab, () => ReactNode> = {
  objects: Outliner,
  assets: AssetPanel,
  shots: FilmPanel,
  history: HistoryPanel,
};

export default function ScenePanel() {
  const collapsed = useLayout((state) => state.collapsed.scene);
  const tab = useLayout((state) => state.sceneTab);
  const setTab = useLayout((state) => state.setSceneTab);
  const Content = tabContent[tab];
  const fullscreen = useUi((state) => state.fullscreen);

  function switchTab(event: KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = event.key === "ArrowRight" ? 1 : sceneTabs.length - 1;
    const next =
      sceneTabs[(sceneTabs.indexOf(tab) + step) % sceneTabs.length];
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
          {sceneTabs.map((id) => (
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
              {tabLabels[id]}
            </button>
          ))}
        </div>
      </div>
      <div
        id="scene-content"
        className="scene-content"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
      >
        <Content />
      </div>
    </aside>
  );
}
