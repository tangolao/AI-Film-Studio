import { useState } from "react";
import type { DragEvent } from "react";
import { Camera, Plus } from "lucide-react";
import {
  addShot,
  createShotCameras,
  moveShot,
  previewShot,
} from "../../cinema/actions";
import { filmPose } from "../../cinema/evaluate";
import { shotMenu } from "../../commands/menus";
import { useShotIndex } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { useShots } from "../../store/useTimelineStore";
import { shotStart } from "../../timeline/timeline";
import { contextMenu } from "../../utils/contextMenu";
import { goToShot } from "../../utils/playback";
import FilmPicture from "./FilmPicture";
import ShotEditor from "./ShotEditor";

/** The picture shows the moment when a flight from the last shot is over. */
function posterTime(index: number) {
  const { shots } = useScene.getState().film;
  const { transition, duration } = shots[index] ?? shots[0];
  const flight =
    transition.type === "smooth"
      ? Math.min(transition.duration, duration - 0.001)
      : 0;
  return shotStart(shots, index) + flight;
}

export default function ShotList() {
  const selected = useShotIndex();
  const shots = useShots();
  const objects = useScene((state) => state.objects);
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<number | null>(null);
  const from = shots.findIndex(({ id }) => id === drag);
  const hasFixedViews = shots.some(({ cameraId }) => cameraId === null);

  function dragOver(index: number, event: DragEvent) {
    if (from < 0) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDrop(index);
  }

  function finish() {
    setDrag(null);
    setDrop(null);
  }

  return (
    <>
      <div className="film-actions">
        <button type="button" className="button" onClick={() => addShot(selected)}>
          <Plus size={14} aria-hidden="true" />
          New shot
        </button>
        {hasFixedViews && (
          <button
            type="button"
            className="button"
            data-tooltip="Turn the fixed views into cameras that you can move"
            onClick={createShotCameras}
          >
            <Camera size={14} aria-hidden="true" />
            Make cameras
          </button>
        )}
      </div>
      <ol className="film-list" aria-label="Shots">
        {shots.map((shot, index) => {
          const camera = shot.cameraId ? objects[shot.cameraId] : null;
          return (
            <li
              key={shot.id}
              className="film-row"
              data-current={selected === index || undefined}
              data-drop={
                drop === index && from !== index
                  ? from < index
                    ? "after"
                    : "before"
                  : undefined
              }
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", shot.name);
                setDrag(shot.id);
              }}
              onDragOver={(event) => dragOver(index, event)}
              onDragEnd={finish}
              onDrop={(event) => {
                event.preventDefault();
                if (drag) moveShot(drag, index);
                finish();
              }}
              onContextMenu={contextMenu(shot.name, shotMenu(index))}
            >
              <FilmPicture
                label={`Play ${shot.name}`}
                readPose={() =>
                  filmPose(useScene.getState(), posterTime(index))
                }
                readTime={() => posterTime(index)}
                onOpen={() => previewShot(index)}
              />
              <button
                type="button"
                className="film-text"
                aria-current={selected === index || undefined}
                onClick={() => goToShot(index)}
              >
                <strong>
                  {index + 1}. {shot.name}
                </strong>
                <small>{camera?.name ?? "Fixed view"}</small>
              </button>
              <span className="shot-length">
                {Math.round(shot.duration * 100) / 100} s
              </span>
            </li>
          );
        })}
      </ol>
      {shots[selected] && <ShotEditor shot={shots[selected]} index={selected} />}
    </>
  );
}
