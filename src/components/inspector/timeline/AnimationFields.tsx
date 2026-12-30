import { Scaling } from "lucide-react";
import { animationChoices } from "../../../commands/timelineMenus";
import { fitClipToSource, patchClip } from "../../../sequence/actions";
import { blendInOf } from "../../../sequence/evaluate";
import type { AnimationClip, Track } from "../../../sequence/types";
import { sequenceLimits } from "../../../sequence/values";
import { useAsset } from "../../../store/useAssetStore";
import {
  CheckSetting,
  NumberSetting,
  SelectSetting,
} from "../../controls/settings";
import TimeField from "./TimeField";

export default function AnimationFields({
  track,
  clip,
}: {
  track: Track;
  clip: AnimationClip;
}) {
  const { id, source, speed, offset, loop, reverse, blendIn, blendOut, length } =
    clip;
  const asset = useAsset(source.assetId);
  const model = asset?.type === "model" ? asset.model : null;
  const info = model?.clips.find(({ name }) => name === source.clip);
  const disabled = track.locked;
  const overlap = blendInOf(clip, track.clips as AnimationClip[]);
  const isOverlap = overlap !== Math.min(blendIn, length);
  const names = [...new Set([source.clip, ...(model?.clips ?? []).map(({ name }) => name)])];

  return (
    <>
      <h4>Source</h4>
      <SelectSetting
        label="Animation"
        value={source.clip}
        options={names.map((value) => ({ value, label: value || "Clip" }))}
        disabled={disabled}
        onChange={(value) =>
          patchClip(
            id,
            {
              source: { ...source, clip: value },
              // A name that the user wrote stays.
              ...(clip.name === source.clip && { name: value }),
            },
            "Change animation",
          )
        }
      />
      <p className="object-type">
        {asset?.name ?? "Missing model"}
        {info && `, ${Math.round(info.duration * 100) / 100} s long`}
      </p>
      {animationChoices(track).length > names.length && (
        <p className="hint">
          Other models with the same bones also fit. Add them with the plus
          button of the track.
        </p>
      )}
      <NumberSetting
        label="Speed"
        unit="x"
        value={speed}
        min={0.1}
        max={3}
        step={0.05}
        limits={sequenceLimits.speed}
        disabled={disabled}
        onChange={(value) => patchClip(id, { speed: value }, "Change speed", "speed")}
      />
      <NumberSetting
        label="Source offset"
        unit="s"
        value={offset}
        min={0}
        max={Math.max(1, info?.duration ?? 1)}
        step={0.01}
        limits={sequenceLimits.offset}
        disabled={disabled}
        onChange={(value) =>
          patchClip(id, { offset: value }, "Change source offset", "offset")
        }
      />
      <CheckSetting
        label="Repeat until the end"
        value={loop}
        disabled={disabled}
        onChange={(value) => patchClip(id, { loop: value }, "Change repeat")}
      />
      <CheckSetting
        label="Play backwards"
        value={reverse}
        disabled={disabled}
        onChange={(value) => patchClip(id, { reverse: value }, "Change direction")}
      />
      <button
        type="button"
        className="button"
        disabled={disabled || !info}
        onClick={() => fitClipToSource(id)}
      >
        <Scaling size={16} aria-hidden="true" />
        Fit length to the source
      </button>
      <h4>Blend</h4>
      <TimeField
        label="Blend in"
        value={blendIn}
        max={length}
        disabled={disabled}
        onChange={(value) => patchClip(id, { blendIn: value }, "Change blend", "in")}
      />
      <TimeField
        label="Blend out"
        value={blendOut}
        max={length}
        disabled={disabled}
        onChange={(value) => patchClip(id, { blendOut: value }, "Change blend", "out")}
      />
      <p className="hint">
        {isOverlap
          ? `The clip before overlaps this one, so they mix for ${overlap} frames.`
          : blendIn > 0
            ? "The clip before goes on until the blend is over."
            : "Zero is a hard change. Clips that overlap always mix."}
      </p>
    </>
  );
}
