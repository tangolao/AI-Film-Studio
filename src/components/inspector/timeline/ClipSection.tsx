import { Play } from "lucide-react";
import { easings } from "../../../cinema/types";
import {
  patchClip,
  playPart,
  setClipEdge,
} from "../../../sequence/actions";
import { clipEnd } from "../../../sequence/evaluate";
import type { Clip, Track } from "../../../sequence/types";
import { markerCategories } from "../../../sequence/types";
import {
  categoryNames,
  environmentNames,
  sequenceLimits,
} from "../../../sequence/values";
import { useScene } from "../../../store/useSceneStore";
import {
  CheckSetting,
  ColorSetting,
  NumberSetting,
  SelectSetting,
} from "../../controls/settings";
import TextField from "../../controls/TextField";
import { useClipProblem } from "../../timeline/useClipProblem";
import AnimationFields from "./AnimationFields";
import MotionFields from "./MotionFields";
import { easingOptions } from "./options";
import TimeField from "./TimeField";

type Props<T extends Clip = Clip> = { track: Track; clip: T };

function ValueFields({ track, clip }: Props) {
  const { id } = clip;
  const disabled = track.locked;
  const patch = (values: Partial<Clip>, label: string, key: string) =>
    patchClip(id, values, label, key);

  if (clip.kind === "visibility") {
    return (
      <SelectSetting
        label="During the clip"
        value={clip.visible ? "visible" : "hidden"}
        options={[
          { value: "visible", label: "The object is visible" },
          { value: "hidden", label: "The object is hidden" },
        ]}
        disabled={disabled}
        onChange={(value) =>
          patch({ visible: value === "visible" }, "Change visibility", "visible")
        }
      />
    );
  }
  if (clip.kind === "event") {
    return (
      <>
        <SelectSetting
          label="Category"
          value={clip.category}
          options={markerCategories.map((value) => ({
            value,
            label: categoryNames[value],
          }))}
          disabled={disabled}
          onChange={(category) => patch({ category }, "Change category", "category")}
        />
        <Notes
          value={clip.notes}
          disabled={disabled}
          onCommit={(notes) => patch({ notes }, "Change notes", "notes")}
        />
      </>
    );
  }
  if (clip.kind === "light" && clip.property === "enabled") {
    return (
      <SelectSetting
        label="During the clip"
        value={clip.value ? "on" : "off"}
        options={[
          { value: "on", label: "The light is on" },
          { value: "off", label: "The light is off" },
        ]}
        disabled={disabled}
        onChange={(value) =>
          patch({ value: value === "on" } as Partial<Clip>, "Switch", "value")
        }
      />
    );
  }
  if (clip.kind !== "light" && clip.kind !== "environment") return null;

  const easing = (
    <SelectSetting
      label="Change"
      value={clip.easing}
      options={easings.map((value) => ({ value, label: easingOptions[value] }))}
      disabled={disabled}
      onChange={(value) => patch({ easing: value } as Partial<Clip>, "Change easing", "easing")}
    />
  );
  if (clip.kind === "light" && clip.property === "color") {
    return (
      <>
        <ColorSetting
          label="Start color"
          value={clip.from}
          disabled={disabled}
          onChange={(from) => patch({ from } as Partial<Clip>, "Change start color", "from")}
        />
        <ColorSetting
          label="End color"
          value={clip.to}
          disabled={disabled}
          onChange={(to) => patch({ to } as Partial<Clip>, "Change end color", "to")}
        />
        {easing}
      </>
    );
  }
  const { property } = clip;
  const limits =
    property === "intensity" ? sequenceLimits.intensity : sequenceLimits[property as "exposure" | "fogDensity"];
  const name =
    property === "intensity"
      ? "intensity"
      : environmentNames[property as "exposure" | "fogDensity"].toLowerCase();
  const numbers = clip as { from: number; to: number };
  const max =
    property === "intensity"
      ? Math.max(10, numbers.from * 2, numbers.to * 2)
      : property === "exposure"
        ? 4
        : 0.5;
  return (
    <>
      {(["from", "to"] as const).map((end) => (
        <NumberSetting
          key={end}
          label={`${end === "from" ? "Start" : "End"} ${name}`}
          value={numbers[end]}
          max={max}
          step={property === "fogDensity" ? 0.001 : 0.01}
          limits={limits}
          disabled={disabled}
          onChange={(value) =>
            patch({ [end]: value } as Partial<Clip>, `Change ${name}`, end)
          }
        />
      ))}
      {easing}
      <p className="hint">The end value stays after the clip, until another clip changes it.</p>
    </>
  );
}

export function Notes({
  value,
  disabled,
  onCommit,
}: {
  value: string;
  disabled?: boolean;
  onCommit: (text: string) => void;
}) {
  return (
    <label className="notes-row">
      <span>Notes</span>
      <textarea
        key={value}
        className="text-field"
        rows={3}
        maxLength={5000}
        defaultValue={value}
        disabled={disabled}
        onBlur={(event) => {
          if (event.target.value !== value) onCommit(event.target.value);
        }}
      />
    </label>
  );
}

export default function ClipSection({ track, clip }: Props) {
  const owner = useScene(({ objects }) => objects[track.objectId ?? ""]?.name);
  const problem = useClipProblem(track, clip);
  const { id, name, start, length, enabled } = clip;
  const { locked } = track;
  const end = clipEnd(clip);

  return (
    <section className="inspector-section" aria-labelledby="clip-title">
      <div className="section-title">
        <h3 id="clip-title">Clip</h3>
        <button
          type="button"
          className="button icon-button"
          aria-label="Play this clip"
          data-tooltip="Play this clip"
          onClick={() => playPart(start, end)}
        >
          <Play size={16} aria-hidden="true" />
        </button>
      </div>
      <TextField
        label="Clip name"
        value={name}
        disabled={locked}
        onCommit={(text) =>
          patchClip(id, { name: text.trim().slice(0, 200) }, "Rename")
        }
      />
      <p className="object-type">
        {track.name}
        {owner && `, on ${owner}`}
      </p>
      {locked && <p className="hint">The track is locked.</p>}
      {problem && (
        <p className="problem-text" role="alert">
          {problem}
        </p>
      )}
      <TimeField
        label="Start"
        value={start}
        max={end - 1}
        disabled={locked}
        onChange={(frame) => patchClip(id, { start: frame }, "Change start", "start")}
      />
      <TimeField
        label="End"
        value={end}
        min={start + 1}
        disabled={locked}
        onChange={(frame) => setClipEdge(id, "end", frame)}
      />
      <TimeField
        label="Length"
        value={length}
        min={1}
        disabled={locked}
        onChange={(frames) => setClipEdge(id, "end", start + frames)}
      />
      <CheckSetting
        label="Clip is on"
        value={enabled}
        disabled={locked}
        onChange={(value) =>
          patchClip(id, { enabled: value }, value ? "Turn on" : "Turn off")
        }
      />
      {clip.kind === "animation" && <AnimationFields track={track} clip={clip} />}
      {clip.kind === "motion" && <MotionFields track={track} clip={clip} />}
      <ValueFields track={track} clip={clip} />
    </section>
  );
}
