import type { ModelAsset } from "../../assets/types";
import { addAnimation, objectForTrack } from "../../sequence/actions";
import { CLIP_DRAG_TYPE, setDraggedClip } from "../../sequence/clipDrag";
import { useUi } from "../../store/useUiStore";

/** The animations of a model. They can be dragged into the timeline. */
export default function ClipChips({ asset }: { asset: ModelAsset }) {
  const { id, name, model } = asset;

  function add(clip: string) {
    const object = objectForTrack("animation");
    if (object) addAnimation(object.id, { assetId: id, clip });
    else {
      useUi
        .getState()
        .notify("Select a model in the scene first, or drag the clip to a track.");
    }
  }

  return (
    <ul className="clip-chips" aria-label={`Animations of ${name}`}>
      {model.clips.map((clip, index) => (
        <li key={`${clip.name}-${index}`}>
          <button
            type="button"
            draggable
            aria-label={`Add ${clip.name || "clip"} to the timeline`}
            data-tooltip="Drag to a track, or click for the selected model"
            onClick={() => add(clip.name)}
            onDragStart={(event) => {
              // The card around it drags the whole model.
              event.stopPropagation();
              event.dataTransfer.setData(CLIP_DRAG_TYPE, clip.name);
              event.dataTransfer.effectAllowed = "copy";
              setDraggedClip({ assetId: id, clip: clip.name });
            }}
            onDragEnd={() => setDraggedClip(null)}
          >
            {clip.name || `Clip ${index + 1}`}
          </button>
        </li>
      ))}
    </ul>
  );
}
