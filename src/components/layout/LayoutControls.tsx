import { PanelBottom, PanelLeft, PanelRight, RotateCcw } from "lucide-react";
import { useLayout } from "../../store/useLayoutStore";

const toggles = [
  { panel: "scene", name: "Sequence panel", Icon: PanelLeft },
  { panel: "timeline", name: "Timeline panel", Icon: PanelBottom },
  { panel: "inspector", name: "Inspector panel", Icon: PanelRight },
] as const;

export default function LayoutControls() {
  const collapsed = useLayout((state) => state.collapsed);
  const toggle = useLayout((state) => state.toggle);
  const resetLayout = useLayout((state) => state.resetLayout);

  return (
    <div className="layout-controls" role="group" aria-label="Workspace layout">
      {toggles.map(({ panel, name, Icon }) => (
        <button
          key={panel}
          type="button"
          aria-label={name}
          aria-pressed={!collapsed[panel]}
          aria-controls={`panel-${panel}`}
          title={`${collapsed[panel] ? "Show" : "Hide"} ${name}`}
          onClick={() => toggle(panel)}
        >
          <Icon size={17} aria-hidden="true" />
        </button>
      ))}
      <button
        type="button"
        aria-label="Reset layout"
        title="Reset layout"
        onClick={resetLayout}
      >
        <RotateCcw size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
