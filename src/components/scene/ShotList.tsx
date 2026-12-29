import { useState } from "react";
import type { DragEvent } from "react";
import { ArrowDown, ArrowUp, Camera, Play, Plus } from "lucide-react";
import {
  addShot,
  createShotCameras,
  moveShot,
  previewShot,
  renameShot,
  setShotCamera,
  setShotDuration,
  setShotEnd,
  setShotStart,
  setShotViewpoint,
  setTransition,
} from "../../cinema/actions";
import { camerasOf } from "../../cinema/changes";
import { filmPose } from "../../cinema/evaluate";
import type { Shot } from "../../cinema/types";
import { shotLimits } from "../../cinema/values";
import { shotMenu } from "../../commands/menus";
import { useShotIndex } from "../../store/usePlaybackStore";
import { useScene } from "../../store/useSceneStore";
import { useShots } from "../../store/useTimelineStore";
import { shotStart } from "../../timeline/timeline";
import { contextMenu } from "../../utils/contextMenu";
import { goToShot } from "../../utils/playback";
import {
  NumberRow,
  NumberSetting,
  SelectSetting,
} from "../controls/settings";
import TextField from "../controls/TextField";
import FilmPicture from "./FilmPicture";

const NO_CAMERA = "";

/** Shows the picture after a flight from the last shot is over. */
function posterPose(index: number) {
  const scene = useScene.getState();
  const { shots } = scene.film;
  const { transition, duration } = shots[index] ?? shots[0];
  const flight =
    transition.type === "smooth"
      ? Math.min(transition.duration, duration - 0.001)
      : 0;
  return filmPose(scene, shotStart(shots, index) + flight);
}

/** The settings of the shot at the playhead. */
function ShotEditor({ shot, index }: { shot: Shot; index: number }) {
  const scene = useScene();
  const { shots } = scene.film;
  const { id, duration, cameraId, transition } = shot;
  const start = shotStart(shots, index);
  const last = shots[index - 1];
  const kindOf = (item?: Shot) =>
    (item?.cameraId && scene.objects[item.cameraId]?.camera?.projection) ||
    "perspective";
  const cannotFly =
    transition.type === "smooth" && !!last && kindOf(last) !== kindOf(shot);

  return (
    <section className="shot-editor" aria-labelledby="shot-title">
      <h3 id="shot-title">
        Shot {index + 1}: {shot.name}
      </h3>
      <TextField
        key={`${id}-name`}
        label="Shot name"
        value={shot.name}
        onCommit={(name) => renameShot(id, name)}
      />
      <SelectSetting
        label="Camera"
        value={cameraId ?? NO_CAMERA}
        options={[
          { value: NO_CAMERA, label: "None, a fixed view" },
          ...camerasOf(scene).map((value) => ({
            value,
            label: scene.objects[value].name,
          })),
        ]}
        onChange={(value) => setShotCamera(id, value || null)}
      />
      {!cameraId && (
        <button
          type="button"
          className="button"
          onClick={() => setShotViewpoint(id)}
        >
          Save the editor view here
        </button>
      )}
      <NumberRow
        label="Length"
        unit="s"
        fields={[
          {
            label: "Shot length",
            value: duration,
            limits: shotLimits.duration,
            onChange: (value) => setShotDuration(id, value),
          },
        ]}
      />
      <NumberRow
        label="Start, end"
        unit="s"
        fields={[
          {
            label: "Shot start",
            value: start,
            limits: last
              ? [
                  start - last.duration + shotLimits.duration[0],
                  start + duration - shotLimits.duration[0],
                ]
              : [0, 0],
            disabled: !last,
            onChange: (value) => setShotStart(id, value),
          },
          {
            label: "Shot end",
            value: start + duration,
            limits: [start + shotLimits.duration[0], start + shotLimits.duration[1]],
            onChange: (value) => setShotEnd(id, value),
          },
        ]}
      />
      <p className="hint">
        A new start moves the cut, so the shot before it changes too. A new end
        moves all later shots.
      </p>
      {last && (
        <SelectSetting
          label="Begins with"
          value={transition.type}
          options={[
            { value: "cut", label: "A hard cut" },
            { value: "smooth", label: "A camera flight" },
          ]}
          onChange={(type) => setTransition(id, { type })}
        />
      )}
      {last && transition.type === "smooth" && (
        <>
          <NumberSetting
            label="Flight time"
            unit="s"
            value={transition.duration}
            min={0.1}
            max={5}
            step={0.1}
            limits={shotLimits.transition}
            onChange={(value) => setTransition(id, { duration: value })}
          />
          <p className="hint">
            The camera flies through the scene from the last view to this one,
            with lens and focus. It does not mix two pictures.
          </p>
          {transition.duration > duration && (
            <p className="warning-text" role="note">
              The flight is longer than the shot, so the camera does not arrive.
            </p>
          )}
          {cannotFly && (
            <p className="warning-text" role="note">
              A perspective and an orthographic camera cannot blend. The film
              shows a hard cut here.
            </p>
          )}
        </>
      )}
      <div className="button-row">
        <button type="button" className="button" onClick={() => previewShot(index)}>
          <Play size={16} aria-hidden="true" />
          Play shot
        </button>
        <button
          type="button"
          className="button icon-button"
          aria-label="Move shot earlier"
          data-tooltip="Move shot earlier"
          disabled={index === 0}
          onClick={() => moveShot(id, index - 1)}
        >
          <ArrowUp size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="button icon-button"
          aria-label="Move shot later"
          data-tooltip="Move shot later"
          disabled={index === shots.length - 1}
          onClick={() => moveShot(id, index + 1)}
        >
          <ArrowDown size={16} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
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
                readPose={() => posterPose(index)}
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
