import { Plus } from "lucide-react";
import { saveDetails } from "../../assets/assetActions";
import {
  assetCategories,
  type AssetCategory,
  type AssetRecord,
  type AssetSource,
} from "../../assets/types";
import { addAsset } from "../../scene/actions";
import { useAsset, useAssets, useFileProblem } from "../../store/useAssetStore";
import TextField from "../controls/TextField";
import Modal from "../overlays/Modal";
import AssetFacts from "./AssetFacts";
import AssetPreview from "./AssetPreview";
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

function DetailsForm({ asset }: { asset: AssetRecord }) {
  const { id, name, category, tags, description, source } = asset;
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
      <label className="asset-field">
        <span>Category</span>
        <select
          value={category}
          onChange={(event) =>
            void saveDetails(id, {
              category: event.target.value as AssetCategory,
            })
          }
        >
          {assetCategories.map((item) => (
            <option key={item} value={item}>
              {categoryName(item)}
            </option>
          ))}
        </select>
      </label>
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

/** The preview studio with all details of one asset. */
export default function AssetDialog() {
  const openId = useAssets((state) => state.openId);
  const setOpen = useAssets((state) => state.setOpen);
  const asset = useAsset(openId);
  const problem = useFileProblem(asset);
  const isInLibrary = useAssets(
    (state) => !!openId && openId in state.records,
  );
  if (!asset) return null;

  return (
    <Modal
      key={asset.id}
      title={asset.name}
      className="asset-dialog"
      onClose={() => setOpen(null)}
    >
      <div className="asset-columns">
        <AssetPreview key={asset.fileHash} asset={asset} />
        <div className="asset-details">
          {isInLibrary && <DetailsForm asset={asset} />}
          <AssetFacts asset={asset} />
          <div className="modal-actions">
            <button
              type="button"
              className="button primary"
              data-autofocus
              disabled={problem !== undefined}
              onClick={() => {
                addAsset(asset);
                setOpen(null);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              Add to scene
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
