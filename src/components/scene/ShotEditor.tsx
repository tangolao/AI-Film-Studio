import { ArrowDown, ArrowUp, Play } from "lucide-react";
import {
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
import type { Shot } from "../../cinema/types";
import { shotLimits } from "../../cinema/values";
import { useScene } from "../../store/useSceneStore";
import { shotStart } from "../../timeline/timeline";
import {
  NumberRow,
  NumberSetting,
  SelectSetting,
} from "../controls/settings";
import TextField from "../controls/TextField";

const NO_CAMERA = "";

/** All settings of one shot. The scene panel and the timeline share it. */
export default function ShotEditor({ shot, index }: { shot: Shot; index: number }) {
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
