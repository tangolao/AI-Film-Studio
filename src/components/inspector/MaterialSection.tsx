import {
  Copy,
  ClipboardPaste,
  Library,
  RotateCcw,
  Share2,
  Split,
  Undo2,
} from "lucide-react";
import {
  askSaveMaterial,
  askShareMaterial,
} from "../../assets/assetActions";
import type { MaterialAsset } from "../../assets/types";
import {
  applyMaterial,
  copyMaterial,
  hasMaterials,
  largerParts,
  linkSharedMaterial,
  makeMaterialUnique,
  pasteMaterial,
  resetMaterial,
  resetMaterialValue,
  restoreOriginal,
  setMaterialTexture,
  setMaterialType,
  setMaterialValues,
} from "../../materials/actions";
import {
  countUsers,
  inheritedStyle,
  materialOf,
  type MaterialTarget,
} from "../../materials/changes";
import {
  hasPart,
  meshesOfPart,
  originalOfPart,
  type ModelParts,
} from "../../materials/parts";
import { originalStyle } from "../../materials/style";
import { materialGroups, type PartKey } from "../../materials/types";
import { isLocked } from "../../scene/hierarchy";
import type { SceneObject } from "../../scene/types";
import { useModelParts } from "../../hooks/useModelParts";
import { useAssets } from "../../store/useAssetStore";
import { activeIdOf, useEditor } from "../../store/useEditorStore";
import { useMaterials } from "../../store/useMaterialStore";
import { useScene } from "../../store/useSceneStore";
import { categoryName } from "../assets/categories";
import MaterialFields from "../materials/MaterialFields";

function PartSelect({
  object,
  parts,
  part,
}: {
  object: SceneObject;
  parts: ModelParts;
  part: PartKey;
}) {
  const setPart = useMaterials((state) => state.setPart);
  if (parts.materials.length < 2 && parts.meshes.length < 2) return null;

  const option = (key: PartKey, name: string) => (
    <option key={key} value={key}>
      {name}
      {object.materials[key] && " (changed)"}
    </option>
  );
  return (
    <label className="select-row">
      <span>Part</span>
      <select
        value={part}
        onChange={(event) => setPart(event.target.value as PartKey)}
      >
        {option("all", "Whole object")}
        <optgroup label="Materials">
          {parts.materials.map(({ name }, index) =>
            option(`material:${index}`, name),
          )}
        </optgroup>
        <optgroup label="Meshes">
          {parts.meshes.map(({ name, index }) => option(`mesh:${index}`, name))}
        </optgroup>
      </select>
    </label>
  );
}

function LibrarySelect({
  target,
  disabled,
}: {
  target: MaterialTarget;
  disabled: boolean;
}) {
  const records = useAssets((state) => state.records);
  const materials = Object.values(records).filter(
    (item): item is MaterialAsset => item.type === "material",
  );
  if (materials.length === 0) {
    return (
      <p className="hint">
        Add starter materials in the asset library to use them here.
      </p>
    );
  }
  return (
    <label className="select-row">
      <span>Library</span>
      <select
        value=""
        disabled={disabled}
        onChange={(event) => {
          const material = materials.find(
            (item) => item.id === event.target.value,
          );
          if (material) applyMaterial([target], material.style, material.name);
        }}
      >
        <option value="">Choose a material</option>
        {materialGroups.map((group) => {
          const own = materials.filter((item) => item.group === group);
          return (
            own.length > 0 && (
              <optgroup key={group} label={categoryName(group)}>
                {own.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </optgroup>
            )
          );
        })}
      </select>
    </label>
  );
}

function SharedSelect({
  target,
  disabled,
}: {
  target: MaterialTarget;
  disabled: boolean;
}) {
  const materials = useScene((state) => state.materials);
  const own = useScene((state) => materialOf(state, target));
  const shared = Object.values(materials).filter((item) => item.shared);
  if (shared.length === 0) return null;
  return (
    <label className="select-row">
      <span>Shared</span>
      <select
        value={own?.shared ? own.id : ""}
        disabled={disabled}
        onChange={(event) => {
          if (event.target.value) linkSharedMaterial(target, event.target.value);
          else makeMaterialUnique(target);
        }}
      >
        <option value="">None</option>
        {shared.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function MaterialEditor({
  object,
  parts,
}: {
  object: SceneObject;
  parts: ModelParts;
}) {
  const wanted = useMaterials((state) => state.part);
  const copied = useMaterials((state) => state.copied);
  const locked = useScene((state) => isLocked(state, object.id));
  const isSimple = object.geometry !== null;
  // The last part can be missing in another model.
  const part: PartKey =
    !isSimple && hasPart(parts, wanted) ? wanted : "material:0";
  const target: MaterialTarget = { objectId: object.id, part };

  const own = useScene((state) => materialOf(state, target));
  const shown = useScene((state) =>
    inheritedStyle(state, target, largerParts(part, parts)),
  );
  const users = useScene((state) => (own ? countUsers(state, own.id) : 0));
  const original = originalOfPart(parts, part);
  const meshes = meshesOfPart(parts, part);

  const status = own?.shared
    ? users > 1
      ? `${own.name} is shared by ${users} objects. A change shows on all of them.`
      : `${own.name} is a shared material, but only this object uses it.`
    : own
      ? `${own.name}, changed for this object only.`
      : shown
        ? `Uses ${shown.name} from a larger part. A change makes an own copy.`
        : isSimple
          ? "The plain material of a new shape."
          : "The original material of the model. A change makes a copy for this object.";

  const actions = [
    {
      label: "Copy material",
      Icon: Copy,
      run: () => copyMaterial(target, parts),
      isOff: false,
    },
    {
      label: copied ? `Paste ${copied.name}` : "Paste material",
      Icon: ClipboardPaste,
      run: () => pasteMaterial(target),
      isOff: locked || !copied,
    },
    {
      label: "Save as library material",
      Icon: Library,
      run: () => void askSaveMaterial(target, parts),
      isOff: false,
    },
    own?.shared
      ? {
          label: "Make material unique",
          Icon: Split,
          run: () => makeMaterialUnique(target),
          isOff: locked,
        }
      : {
          label: "Share with other objects",
          Icon: Share2,
          run: () => void askShareMaterial(target, parts),
          isOff: locked,
        },
    {
      label: "Reset material",
      Icon: RotateCcw,
      run: () => resetMaterial(target),
      isOff: locked || !own,
    },
    {
      label: isSimple ? "Back to the plain material" : "Restore original material",
      Icon: Undo2,
      run: () => restoreOriginal(target),
      isOff: locked || !own,
    },
  ];

  return (
    <section className="inspector-section" aria-label="Material">
      <PartSelect object={object} parts={parts} part={part} />
      <p className="hint">{status}</p>
      {part === "all" && parts.materials.length > 1 && (
        <p className="hint">
          Each change goes to every part without an own material. The values
          below come from {original?.name}.
        </p>
      )}
      <div className="button-group" role="group" aria-label="Material actions">
        {actions.map(({ label, Icon, run, isOff }) => (
          <button
            key={label}
            type="button"
            className="button icon-button"
            aria-label={label}
            aria-disabled={isOff || undefined}
            data-tooltip={label}
            onClick={() => {
              if (!isOff) run();
            }}
          >
            <Icon size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
      <LibrarySelect target={target} disabled={locked} />
      <SharedSelect target={target} disabled={locked} />
      {locked && <p className="hint">Unlock this object to edit it.</p>}
      {original?.hasPaint && shown?.style.base !== "blank" && (
        <p className="hint">
          This model has colors painted on its points. The base color is mixed
          with them.
        </p>
      )}
      <MaterialFields
        // A new part must not keep the text of the last one.
        key={`${object.id}-${part}`}
        withoutUv={meshes.filter((mesh) => !mesh.hasUv).map((mesh) => mesh.name)}
        editor={{
          style: shown?.style ?? originalStyle,
          start: shown?.start ?? null,
          original,
          disabled: locked,
          setValues: (patch) => setMaterialValues(target, parts, patch),
          resetValue: (key) => resetMaterialValue(target, parts, key),
          setTexture: (slot, settings, isNew) =>
            setMaterialTexture(target, parts, slot, settings, isNew),
          setType: (type) => setMaterialType(target, parts, type),
        }}
      />
    </section>
  );
}

/** Edits the materials of the active object. */
export default function MaterialSection() {
  const id = useEditor(activeIdOf);
  const object = useScene((state) => (id ? state.objects[id] : undefined));
  const parts = useModelParts(object);

  if (object && parts && hasMaterials(object)) {
    return <MaterialEditor object={object} parts={parts} />;
  }
  return (
    <section className="inspector-section" aria-label="Material">
      {!object ? (
        <p className="hint" lang="th">
          เลือกวัตถุในฉากหรือในรายการเพื่อแก้ไขวัสดุ
        </p>
      ) : (
        <p className="hint">
          {object.type === "group"
            ? "A group has no material. Select an object inside it."
            : object.asset?.source === "builtin"
              ? "The materials of the demo Skimmer are fixed."
              : "The model is loading, or its file is missing."}
        </p>
      )}
    </section>
  );
}
