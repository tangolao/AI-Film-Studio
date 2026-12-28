import { panelMenu } from "../../commands/menus";
import { useLayout } from "../../store/useLayoutStore";
import { useStudio, type Vector } from "../../store/useStudioStore";
import { useUi } from "../../store/useUiStore";
import { contextMenu } from "../../utils/contextMenu";
import CommandButton from "../controls/CommandButton";
import Slider from "../controls/Slider";

const sceneSliders = [
  ["altitude", "Altitude", 0.6, 2],
  ["speed", "Playback speed", 0.2, 2],
  ["light", "Sunlight", 0, 6],
] as const;

const modeSettings = {
  translate: { title: "Offset", min: -5, max: 5, step: 0.01, factor: 1 },
  rotate: {
    title: "Rotation in degrees",
    min: -180,
    max: 180,
    step: 1,
    factor: 180 / Math.PI,
  },
  scale: { title: "Scale", min: 0.1, max: 5, step: 0.01, factor: 1 },
} as const;

const axes = ["x", "y", "z"] as const;

function ObjectSection() {
  const mode = useStudio((state) => state.mode);
  const pose = useStudio((state) => state.pose);
  const selected = useStudio((state) => state.selected);
  const playing = useStudio((state) => state.playing);
  const update = useStudio((state) => state.update);
  const { title, min, max, step, factor } = modeSettings[mode];

  return (
    <section className="inspector-section" aria-labelledby="object-title">
      <h3 id="object-title">Skimmer</h3>
      <div className="tool-tabs" role="group" aria-label="Transform tool">
        <CommandButton id="tool.translate" text="Move" />
        <CommandButton id="tool.rotate" text="Rotate" />
        <CommandButton id="tool.scale" text="Scale" />
      </div>
      {selected ? (
        <>
          <h4>{title}</h4>
          {pose[mode].map((value, index) => (
            <Slider
              key={axes[index]}
              label={axes[index].toUpperCase()}
              axis={axes[index]}
              value={value * factor}
              min={min}
              max={max}
              step={step}
              digits={2}
              disabled={playing}
              onChange={(next) => {
                const vector: Vector = [...pose[mode]];
                vector[index] = next / factor;
                update({ pose: { ...pose, [mode]: vector } });
              }}
            />
          ))}
          <div className="button-row">
            <CommandButton id="object.reset" text="Reset object" />
            <button
              type="button"
              className="button"
              onClick={() => update({ selected: false })}
            >
              Done
            </button>
          </div>
        </>
      ) : (
        <p className="hint" lang="th">
          คลิกยานหรือเลือกเครื่องมือเพื่อแก้ไข
        </p>
      )}
    </section>
  );
}

function SceneSlider({
  name,
  label,
  min,
  max,
}: {
  name: (typeof sceneSliders)[number][0];
  label: string;
  min: number;
  max: number;
}) {
  const value = useStudio((state) => state[name]);
  const update = useStudio((state) => state.update);

  return (
    <Slider
      label={label}
      value={value}
      min={min}
      max={max}
      step={0.1}
      digits={1}
      onChange={(next) => update({ [name]: next })}
    />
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
      <section className="inspector-section" aria-labelledby="settings-title">
        <h3 id="settings-title">Scene</h3>
        {sceneSliders.map(([name, label, min, max]) => (
          <SceneSlider key={name} name={name} label={label} min={min} max={max} />
        ))}
      </section>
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
