import type { KeyboardEvent, PointerEvent } from "react";
import { useLayout } from "../../store/useLayoutStore";
import { useUi } from "../../store/useUiStore";
import type { PanelId } from "../../utils/workspaceLayout";

type Props = {
  panel: PanelId;
  label: string;
  size: number;
  min: number;
  max: number;
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  onDoubleClick: () => void;
};

export default function ResizeHandle({
  panel,
  label,
  size,
  min,
  max,
  ...events
}: Props) {
  const collapsed = useLayout((state) => state.collapsed[panel]);
  const fullscreen = useUi((state) => state.fullscreen);

  return (
    <div
      className={`resize-handle resize-${panel}`}
      role="separator"
      tabIndex={0}
      inert={collapsed || fullscreen}
      title="Drag to resize. Double-click to reset."
      aria-label={label}
      aria-controls={`panel-${panel}`}
      aria-orientation={panel === "timeline" ? "horizontal" : "vertical"}
      aria-valuenow={size}
      aria-valuemin={min}
      aria-valuemax={max}
      {...events}
    />
  );
}
