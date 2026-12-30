import { Eye, FileSearch, PersonStanding, Scaling } from "lucide-react";
import { modelSize } from "../../assets/analyzeModel";
import { askRelinkAsset } from "../../assets/assetActions";
import { fitModelSize, setAnimation } from "../../scene/actions";
import type { SceneObject } from "../../scene/types";
import { addTrack, moveAnimationToTimeline } from "../../sequence/actions";
import { useAsset, useAssets, useFileProblem } from "../../store/useAssetStore";
import { useScene } from "../../store/useSceneStore";
import { formatLength, formatNumber } from "../../utils/formatSize";
import Slider from "../controls/Slider";

type Props = { object: SceneObject; assetId: string; locked: boolean };

/** Shows which library asset an object uses, and the clip that it plays. */
export default function ModelSection({ object, assetId, locked }: Props) {
  const found = useAsset(assetId);
  const asset = found?.type === "model" ? found : undefined;
  const problem = useFileProblem(asset);
  const { id, animation, transform } = object;
  const hasTracks = useScene(({ sequence }) =>
    sequence.tracks.some(
      ({ kind, objectId }) => kind === "animation" && objectId === id,
    ),
  );

  if (!asset) {
    return (
      <section className="inspector-section" aria-label="Model">
        <p className="hint">
          The model of this object is unknown. Undo the change, or delete the
          object.
        </p>
      </section>
    );
  }

  const { model, name } = asset;
  const size = modelSize(model);
  const [x, y, z] = transform.scale;

  return (
    <section className="inspector-section" aria-labelledby="model-title">
      <div className="section-title">
        <h3 id="model-title">Model</h3>
        <button
          type="button"
          className="button icon-button"
          aria-label={`Preview ${name}`}
          data-tooltip="Preview and details"
          onClick={() => useAssets.getState().setOpen(asset.id)}
        >
          <Eye size={16} aria-hidden="true" />
        </button>
      </div>
      <p className="object-type">
        {name}, {formatNumber(model.triangles)} triangles
        <br />
        {formatLength(size.x * x)} × {formatLength(size.y * y)} ×{" "}
        {formatLength(size.z * z)}
      </p>
      {problem && (
        <>
          <p className="problem-text" role="alert">
            {problem === "missing"
              ? "The model file is not in this browser. The scene shows a box in its place."
              : "The model file is damaged. The scene shows a box in its place."}
          </p>
          <button
            type="button"
            className="button"
            onClick={() => void askRelinkAsset(asset.id, name)}
          >
            <FileSearch size={16} aria-hidden="true" />
            Find file
          </button>
        </>
      )}
      <button
        type="button"
        className="button"
        disabled={locked}
        onClick={() => fitModelSize(id, model)}
      >
        <Scaling size={16} aria-hidden="true" />
        Fit to 2 meters
      </button>
      {model.clips.length > 0 && (
        <>
          <label className="select-row">
            <span>Clip</span>
            <select
              value={animation?.clip ?? ""}
              disabled={locked}
              onChange={(event) => {
                const clip = event.target.value;
                setAnimation(
                  id,
                  clip
                    ? { speed: 1, loop: true, ...animation, clip }
                    : null,
                );
              }}
            >
              <option value="">None</option>
              {model.clips.map((clip, index) => (
                <option key={`${clip.name}-${index}`} value={clip.name}>
                  {clip.name || `Clip ${index + 1}`}
                </option>
              ))}
            </select>
          </label>
          {animation && (
            <>
              <Slider
                label="Clip speed"
                value={animation.speed}
                min={0}
                max={3}
                step={0.05}
                digits={2}
                disabled={locked}
                onChange={(speed) => setAnimation(id, { ...animation, speed })}
              />
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={animation.loop}
                  disabled={locked}
                  onChange={(event) =>
                    setAnimation(id, {
                      ...animation,
                      loop: event.target.checked,
                    })
                  }
                />
                Repeat the clip
              </label>
              <p className="hint">The clip moves with the timeline.</p>
            </>
          )}
          {hasTracks ? (
            <p className="hint">
              This object has an animation track. Its clips play over the clip
              here.
            </p>
          ) : (
            <button
              type="button"
              className="button"
              onClick={() =>
                animation
                  ? moveAnimationToTimeline(id)
                  : void addTrack("animation", id)
              }
            >
              <PersonStanding size={16} aria-hidden="true" />
              {animation ? "Copy the clip to the timeline" : "Add animation track"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
