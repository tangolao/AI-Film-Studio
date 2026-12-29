import { saveDetails } from "../../assets/assetActions";
import {
  assetCategories,
  type AssetCategory,
  type AssetRecord,
  type AssetSource,
} from "../../assets/types";
import { materialGroups, type MaterialGroup } from "../../materials/types";
import TextField from "../controls/TextField";
import { categoryName } from "./categories";

const MAX_TAG_LENGTH = 40;

function readTags(text: string) {
  const tags = text
    .split(",")
    .map((tag) => tag.trim().toLowerCase().slice(0, MAX_TAG_LENGTH))
    .filter((tag) => tag !== "");
  return [...new Set(tags)].slice(0, 50);
}

function Field({
  label,
  value,
  isRequired = false,
  onCommit,
}: {
  label: string;
  value: string;
  isRequired?: boolean;
  onCommit: (text: string) => void;
}) {
  return (
    <div className="asset-field">
      <span aria-hidden="true">{label}</span>
      <TextField
        label={label}
        value={value}
        isValid={(text) =>
          text.length <= 200 && (!isRequired || text.trim() !== "")
        }
        onCommit={(text) => onCommit(text.trim())}
      />
    </div>
  );
}

function ChoiceField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
}) {
  return (
    <label className="asset-field">
      <span>{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((item) => (
          <option key={item} value={item}>
            {categoryName(item)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The details of an asset that the user can edit. */
export default function AssetDetails({ asset }: { asset: AssetRecord }) {
  const { id, name, tags, description, source } = asset;
  const saveSource = (patch: Partial<AssetSource>) =>
    void saveDetails(id, { source: { ...source, ...patch } });

  return (
    <div className="asset-form">
      <Field
        label="Name"
        value={name}
        isRequired
        onCommit={(text) => void saveDetails(id, { name: text })}
      />
      {asset.type === "model" && (
        <ChoiceField<AssetCategory>
          label="Category"
          value={asset.category}
          options={assetCategories}
          onChange={(category) => void saveDetails(id, { category })}
        />
      )}
      {asset.type === "material" && (
        <ChoiceField<MaterialGroup>
          label="Category"
          value={asset.group}
          options={materialGroups}
          onChange={(group) => void saveDetails(id, { group })}
        />
      )}
      <Field
        label="Tags"
        value={tags.join(", ")}
        onCommit={(text) => void saveDetails(id, { tags: readTags(text) })}
      />
      <Field
        label="Description"
        value={description}
        onCommit={(text) => void saveDetails(id, { description: text })}
      />
      <Field
        label="Author"
        value={source.author}
        onCommit={(author) => saveSource({ author })}
      />
      <Field
        label="License"
        value={source.license}
        onCommit={(license) => saveSource({ license })}
      />
      <Field
        label="Web page"
        value={source.url}
        onCommit={(url) => saveSource({ url })}
      />
    </div>
  );
}
