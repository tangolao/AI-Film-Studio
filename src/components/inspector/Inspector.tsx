import { panelMenu } from "../../commands/menus";
import { setEnvironment } from "../../scene/actions";
import { useLayout } from "../../store/useLayoutStore";
import { usePlayback } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { useUi } from "../../store/useUiStore";
import { contextMenu } from "../../utils/contextMenu";
import CommandButton from "../controls/CommandButton";
import Slider from "../controls/Slider";
import ObjectSection from "./ObjectSection";

function SceneSection() {
  const { altitude, sunlight } = useScene((state) => state.environment);
  const speed = usePlayback((state) => state.speed);
  const update = usePlayback((state) => state.update);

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
        onChange={(value) => update({ speed: value })}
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

export default function Inspector() {
  const collapsed = useLayout((state) => state.collapsed.inspector);
  const fullscreen = useUi((state) => state.fullscreen);

  return (
    <aside
      id="panel-inspector"
      className="panel studio-inspector"
      aria-labelledby="inspector-title"
      inert={collapsed || fullscreen}
      onContextMenu={contextMenu("Panels", panelMenu)}
    >
      <h2 id="inspector-title">Inspector</h2>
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
    </aside>
  );
}
