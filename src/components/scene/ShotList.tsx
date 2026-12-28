import { shotMenu } from "../../commands/menus";
import { usePlayback } from "../../store/usePlaybackStore";
import { seconds, shotAt, shots } from "../../types/studio";
import { contextMenu } from "../../utils/contextMenu";
import { goToShot } from "../../utils/playback";

export default function ShotList() {
  const selected = usePlayback((state) => shotAt(state.time));

  return (
    <>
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
    </>
  );
}
