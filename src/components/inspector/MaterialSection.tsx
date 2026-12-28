import { setMaterial } from "../../scene/actions";
import type { Material, ObjectId } from "../../scene/types";
import Slider from "../controls/Slider";
import TextField from "../controls/TextField";

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const sliders = [
  ["roughness", "Roughness"],
  ["metalness", "Metalness"],
] as const;

type Props = { id: ObjectId; material: Material; locked: boolean };

export default function MaterialSection({ id, material, locked }: Props) {
  return (
    <section className="inspector-section" aria-labelledby="material-title">
      <h3 id="material-title">Material</h3>
      <div className="color-row">
        <span>Color</span>
        <input
          type="color"
          aria-label="Color"
          value={material.color}
          disabled={locked}
          onChange={(event) => setMaterial(id, { color: event.target.value })}
        />
        <TextField
          key={id}
          label="Color code"
          value={material.color}
          disabled={locked}
          isValid={(text) => HEX_COLOR.test(text.trim())}
          onCommit={(text) =>
            setMaterial(id, { color: text.trim().toLowerCase() })
          }
        />
      </div>
      {sliders.map(([key, label]) => (
        <Slider
          key={key}
          label={label}
          value={material[key]}
          min={0}
          max={1}
          step={0.01}
          digits={2}
          disabled={locked}
          onChange={(value) => setMaterial(id, { [key]: value })}
        />
      ))}
    </section>
  );
}
