import { useState } from "react";
import { Check } from "lucide-react";
import { applyLighting } from "../../lighting/actions";
import { lightingPresets } from "../../lighting/presets";
import { timePresets, withTimePreset } from "../../lighting/timeOfDay";
import type { LightingSetup, LightType } from "../../lighting/types";
import { newWorld } from "../../lighting/values";
import { useAssets } from "../../store/useAssetStore";
import { useUi } from "../../store/useUiStore";
import Modal from "../overlays/Modal";
import LightingPreview from "./LightingPreview";

type Choice = {
  id: string;
  name: string;
  description: string;
  setup: LightingSetup;
};

const timeChoices: Choice[] = timePresets.map(({ id, name }) => ({
  id: `time-${id}`,
  name,
  description: "Sky, sun, and ambient light for this time of day.",
  setup: { lights: [], world: withTimePreset(newWorld, id), exposure: 1 },
}));

const typeNames: Record<LightType, string> = {
  directional: "directional light",
  point: "point light",
  spot: "spot light",
  area: "area light",
  hemisphere: "hemisphere light",
  ambient: "ambient light",
};

function ChoiceGroup({
  title,
  choices,
  current,
  onChoose,
}: {
  title: string;
  choices: Choice[];
  current: string;
  onChoose: (id: string) => void;
}) {
  return (
    <fieldset className="lighting-group">
      <legend>{title}</legend>
      {choices.map(({ id, name }) => (
        <label key={id} className="lighting-choice">
          <input
            type="radio"
            name="lighting"
            className="visually-hidden"
            data-autofocus={current === id ? "" : undefined}
            checked={current === id}
            onChange={() => onChoose(id)}
          />
          {name}
        </label>
      ))}
    </fieldset>
  );
}

/** Lets the user compare lightings before one goes into the scene. */
export default function LightingDialog() {
  const isOpen = useUi((state) => state.lightingOpen);
  return isOpen ? <Content /> : null;
}

function Content() {
  const setOpen = useUi((state) => state.setLightingOpen);
  const records = useAssets((state) => state.records);
  const [chosenId, setChosenId] = useState(lightingPresets[0].id);
  const saved: Choice[] = Object.values(records)
    .filter((asset) => asset.type === "lighting")
    .map(({ id, name, description, setup }) => ({
      id,
      name,
      description: description || "Saved by you.",
      setup,
    }));
  const chosen =
    [...lightingPresets, ...timeChoices, ...saved].find(
      ({ id }) => id === chosenId,
    ) ?? lightingPresets[0];
  const { lights, world } = chosen.setup;

  return (
    <Modal
      title="Lighting presets"
      className="asset-dialog"
      onClose={() => setOpen(false)}
    >
      <div className="asset-columns">
        <div className="asset-preview">
          <LightingPreview setup={chosen.setup} />
          <p>{chosen.description}</p>
          <ul className="light-list" aria-label={`Lights of ${chosen.name}`}>
            {world.sun.enabled && <li>Sun{world.sun.shadow.enabled && ", shadows"}</li>}
            {lights.map(({ name, light }) => (
              <li key={name}>
                {name}, {typeNames[light.type]}
                {light.shadow.enabled && ", shadows"}
              </li>
            ))}
          </ul>
        </div>
        <div className="asset-details">
          <ChoiceGroup
            title="Lighting"
            choices={lightingPresets}
            current={chosen.id}
            onChoose={setChosenId}
          />
          <ChoiceGroup
            title="Time of day"
            choices={timeChoices}
            current={chosen.id}
            onChoose={setChosenId}
          />
          {saved.length > 0 && (
            <ChoiceGroup
              title="Saved"
              choices={saved}
              current={chosen.id}
              onChoose={setChosenId}
            />
          )}
          <p className="hint">
            The lights are normal objects. You can move, change, and delete each
            one afterwards. They stand around the selected object, or around the
            center of the scene.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="button primary"
              onClick={() => {
                // The question about existing lights needs the dialog closed.
                setOpen(false);
                void applyLighting(chosen.setup, chosen.name);
              }}
            >
              <Check size={16} aria-hidden="true" />
              Use lighting
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
