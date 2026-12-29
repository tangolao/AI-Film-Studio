import { useEditor } from "../../store/useEditorStore";
import CameraList from "./CameraList";
import ShotList from "./ShotList";

const parts = { shots: "Shots", cameras: "Cameras" } as const;

/** Shots and the cameras that they use. */
export default function FilmPanel() {
  const tab = useEditor((state) => state.filmTab);
  const update = useEditor((state) => state.update);
  return (
    <>
      <div className="film-switch" role="group" aria-label="Show">
        {(Object.keys(parts) as (keyof typeof parts)[]).map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => update({ filmTab: id })}
          >
            {parts[id]}
          </button>
        ))}
      </div>
      {tab === "shots" ? <ShotList /> : <CameraList />}
    </>
  );
}
