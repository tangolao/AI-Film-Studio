import { setShadowUse } from "../../lighting/actions";
import { renameObject } from "../../scene/actions";
import { ancestorsOf, isLocked } from "../../scene/hierarchy";
import { activeIdOf, useEditor } from "../../store/useEditorStore";
import { useScene } from "../../store/useSceneStore";
import CommandButton from "../controls/CommandButton";
import { CheckSetting } from "../controls/settings";
import TextField from "../controls/TextField";
import { objectIcon, objectTypeName } from "../scene/objectIcon";
import CameraSection from "./CameraSection";
import LightSection from "./LightSection";
import ModelSection from "./ModelSection";
import TransformSection from "./TransformSection";

/** Shows the properties of the active object. */
export default function ObjectSection() {
  const id = useEditor(activeIdOf);
  const count = useEditor((state) => state.selectedIds.length);
  const object = useScene((state) => (id ? state.objects[id] : undefined));
  const locked = useScene((state) => !!id && isLocked(state, id));
  const lockedParent = useScene((state) =>
    id
      ? ancestorsOf(state, id).find((parent) => parent.locked)?.name
      : undefined,
  );

  if (!object) {
    return (
      <section className="inspector-section" aria-label="Object">
        <p className="hint" lang="th">
          เลือกวัตถุในฉากหรือในรายการเพื่อแก้ไข
        </p>
      </section>
    );
  }

  const Icon = objectIcon(object);

  return (
    <>
      <section className="inspector-section" aria-label="Object">
        <div className="object-name">
          <Icon size={16} aria-hidden="true" />
          <TextField
            key={object.id}
            label="Object name"
            value={object.name}
            disabled={locked}
            onCommit={(name) => renameObject(object.id, name)}
          />
          <CommandButton id="object.visible" />
          <CommandButton id="object.locked" />
        </div>
        <p className="object-type">
          {objectTypeName(object)}
          {count > 1 && `, and ${count - 1} more selected`}
        </p>
        {locked && (
          <p className="hint">
            {lockedParent
              ? `Locked by ${lockedParent}. Unlock it to edit this object.`
              : "Unlock this object to edit it."}
          </p>
        )}
      </section>
      {object.light && (
        <LightSection
          key={object.id}
          object={object}
          light={object.light}
          locked={locked}
        />
      )}
      {object.camera && (
        <CameraSection
          key={object.id}
          object={object}
          camera={object.camera}
          locked={locked}
        />
      )}
      <TransformSection object={object} locked={locked} />
      {object.asset?.source === "library" && (
        <ModelSection
          key={object.id}
          object={object}
          assetId={object.asset.id}
          locked={locked}
        />
      )}
      {(object.geometry || object.asset) && (
        <section className="inspector-section" aria-labelledby="receive-title">
          <h3 id="receive-title">Shadows</h3>
          <CheckSetting
            label="Casts shadows"
            value={object.castShadow}
            disabled={locked}
            onChange={(castShadow) => setShadowUse(object.id, { castShadow })}
          />
          <CheckSetting
            label="Shows shadows of other objects"
            value={object.receiveShadow}
            disabled={locked}
            onChange={(receiveShadow) =>
              setShadowUse(object.id, { receiveShadow })
            }
          />
        </section>
      )}
    </>
  );
}
