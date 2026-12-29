import { shotMenu } from "../../commands/menus";
import { useShotIndex } from "../../store/usePlaybackStore";
import { useTimeline } from "../../store/useTimelineStore";
import { contextMenu } from "../../utils/contextMenu";
import { goToShot } from "../../utils/playback";

export default function ShotList() {
  const selected = useShotIndex();
  const shots = useTimeline((state) => state.shots);

  return (
    <>
      <ol className="shot-list">
        {shots.map((shot, index) => (
          <li key={shot.id}>
            <button
              type="button"
              className="shot"
              aria-current={selected === index || undefined}
              onClick={() => goToShot(index)}
              onContextMenu={contextMenu(shot.name, shotMenu(index))}
            >
              <span className="shot-number">{index + 1}</span>
              <span className="shot-name">{shot.name}</span>
              <span className="shot-length">{shot.duration} s</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="hint" lang="th">
        เลือกช็อตเพื่อเปลี่ยนมุมกล้อง
      </p>
    </>
  );
}
