import { timelineMenu } from "../../commands/timelineMenus";
import { useLayout } from "../../store/useLayoutStore";
import { useUi } from "../../store/useUiStore";
import { contextMenu } from "../../utils/contextMenu";
import SequenceEditor from "./SequenceEditor";
import Transport from "./Transport";

export default function Timeline() {
  const collapsed = useLayout((state) => state.collapsed.timeline);
  const fullscreen = useUi((state) => state.fullscreen);
  const isHidden = collapsed || fullscreen;

  return (
    <footer
      id="panel-timeline"
      className="panel studio-timeline"
      aria-labelledby="timeline-title"
      role="region"
      inert={isHidden}
      onContextMenu={contextMenu("Timeline", timelineMenu)}
    >
      <h2 id="timeline-title" className="visually-hidden">
        Timeline
      </h2>
      <Transport />
      <SequenceEditor />
    </footer>
  );
}
