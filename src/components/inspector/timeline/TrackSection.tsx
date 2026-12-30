import { MousePointer2 } from "lucide-react";
import {
  objectsForTrack,
  renameTrack,
  selectObjectOfTrack,
  setTrackFlag,
  setTrackObject,
} from "../../../sequence/actions";
import type { Track } from "../../../sequence/types";
import { trackNames } from "../../../sequence/values";
import { useScene } from "../../../store/useSceneStore";
import { CheckSetting, SelectSetting } from "../../controls/settings";
import TextField from "../../controls/TextField";
import { useTrackProblem } from "../../timeline/useClipProblem";

export default function TrackSection({ track }: { track: Track }) {
  const { id, name, kind, objectId, clips, muted, solo, locked } = track;
  // The list of objects changes with the scene.
  useScene((state) => state.objects);
  const problem = useTrackProblem(track);
  const hasObject = kind !== "environment" && kind !== "event";

  return (
    <section className="inspector-section" aria-labelledby="track-title">
      <h3 id="track-title">Track</h3>
      <TextField
        label="Track name"
        value={name}
        disabled={locked}
        onCommit={(text) => renameTrack(id, text)}
      />
      <p className="object-type">
        {trackNames[kind]}, {clips.length} {clips.length === 1 ? "clip" : "clips"}
      </p>
      {problem && (
        <p className="problem-text" role="alert">
          {problem}
        </p>
      )}
      {hasObject && (
        <SelectSetting
          label="Object"
          value={problem ? "" : (objectId ?? "")}
          options={[
            ...(problem ? [{ value: "", label: "Choose an object" }] : []),
            ...objectsForTrack(kind).map((object) => ({
              value: object.id,
              label: object.name,
            })),
          ]}
          disabled={locked}
          onChange={(value) => value && setTrackObject(id, value)}
        />
      )}
      {(["muted", "solo", "locked"] as const).map((flag) => (
        <CheckSetting
          key={flag}
          label={
            {
              muted: "Mute: the track has no effect",
              solo: "Solo: only solo tracks have an effect",
              locked: "Lock: nothing can change",
            }[flag]
          }
          value={{ muted, solo, locked }[flag]}
          onChange={(value) => setTrackFlag([id], flag, value)}
        />
      ))}
      <p className="hint">
        When two tracks change the same thing, the upper track wins.
      </p>
      {hasObject && !problem && (
        <button
          type="button"
          className="button"
          onClick={() => selectObjectOfTrack(id)}
        >
          <MousePointer2 size={16} aria-hidden="true" />
          Select the object
        </button>
      )}
    </section>
  );
}
