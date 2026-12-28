import { panelMenu, shotMenu } from "../../commands/menus";
import { useLayout } from "../../store/useLayoutStore";
import { useStudio } from "../../store/useStudioStore";
import { useUi } from "../../store/useUiStore";
import { seconds, shotAt, shots } from "../../types/studio";
import { contextMenu } from "../../utils/contextMenu";
import { goToShot } from "../../utils/playback";

export default function ScenePanel() {
  const selected = useStudio((state) => shotAt(state.time));
  const collapsed = useLayout((state) => state.collapsed.scene);
  const fullscreen = useUi((state) => state.fullscreen);

  return (
    <aside
      id="panel-scene"
      className="panel studio-scene"
      aria-labelledby="scene-title"
      inert={collapsed || fullscreen}
      onContextMenu={contextMenu("Panels", panelMenu)}
    >
      <h2 id="scene-title">Sequence</h2>
      <ol className="shot-list">
        {shots.map((shot, index) => (
          <li key={shot.name}>
            <button
              type="button"
              className="shot"
              aria-current={selected === index || undefined}
              onClick={() => goToShot(index)}
              onContextMenu={contextMenu(shot.name, shotMenu(index))}
            >
              <span className="shot-number">{index + 1}</span>
              <span className="shot-name">{shot.name}</span>
              <span className="shot-length">{seconds} s</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="hint" lang="th">
        เลือกช็อตเพื่อเปลี่ยนมุมกล้อง
      </p>
    </aside>
  );
}
