import { Copy, Trash2 } from "lucide-react";
import {
  changeMarker,
  deleteMarker,
  duplicateMarker,
} from "../../../sequence/actions";
import { markerCategories, type Marker } from "../../../sequence/types";
import { categoryColors, categoryNames } from "../../../sequence/values";
import { ColorSetting, SelectSetting } from "../../controls/settings";
import TextField from "../../controls/TextField";
import { Notes } from "./ClipSection";
import TimeField from "./TimeField";

export default function MarkerSection({ marker }: { marker: Marker }) {
  const { id, name, frame, color, category, notes } = marker;

  return (
    <section className="inspector-section" aria-labelledby="marker-title">
      <h3 id="marker-title">Marker</h3>
      <TextField
        label="Marker name"
        value={name}
        onCommit={(text) =>
          changeMarker(id, { name: text.trim().slice(0, 200) }, "Rename")
        }
      />
      <TimeField
        label="Time"
        value={frame}
        onChange={(value) => changeMarker(id, { frame: value }, "Move")}
      />
      <SelectSetting
        label="Category"
        value={category}
        options={markerCategories.map((value) => ({
          value,
          label: categoryNames[value],
        }))}
        onChange={(value) =>
          changeMarker(
            id,
            {
              category: value,
              // A color that the user chose stays.
              ...(color === categoryColors[category] && {
                color: categoryColors[value],
              }),
            },
            "Change",
          )
        }
      />
      <ColorSetting
        label="Color"
        value={color}
        onChange={(value) => changeMarker(id, { color: value }, "Color", "color")}
      />
      <Notes
        value={notes}
        onCommit={(text) => changeMarker(id, { notes: text }, "Change")}
      />
      <p className="hint">Markers are notes for you. They never run anything.</p>
      <div className="button-row">
        <button type="button" className="button" onClick={() => duplicateMarker(id)}>
          <Copy size={16} aria-hidden="true" />
          Duplicate
        </button>
        <button type="button" className="button" onClick={() => deleteMarker(id)}>
          <Trash2 size={16} aria-hidden="true" />
          Delete
        </button>
      </div>
    </section>
  );
}
