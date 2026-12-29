import { Check, FileSearch, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import {
  applyLibraryMaterial,
  applyLibraryTexture,
  askRelinkAsset,
} from "../../assets/assetActions";
import { isLargeTexture, textureMemory } from "../../assets/imageFile";
import { loadBundle } from "../../assets/library";
import type { ModelAsset, TextureAsset } from "../../assets/types";
import { addAsset } from "../../scene/actions";
import { useAsset, useAssets, useFileProblem } from "../../store/useAssetStore";
import { useEditor } from "../../store/useEditorStore";
import { formatFullDate } from "../../utils/formatDate";
import { formatSize } from "../../utils/formatSize";
import MaterialAssetEditor from "../materials/MaterialAssetEditor";
import Modal from "../overlays/Modal";
import AssetDetails from "./AssetDetails";
import AssetFacts, { FactList } from "./AssetFacts";
import AssetPreview from "./AssetPreview";

const close = () => useAssets.getState().setOpen(null);

function useIsInLibrary(id: string) {
  return useAssets((state) => id in state.records);
}

function ModelContent({ asset }: { asset: ModelAsset }) {
  const problem = useFileProblem(asset);
  return (
    <div className="asset-columns">
      <AssetPreview key={asset.fileHash} asset={asset} />
      <div className="asset-details">
        {useIsInLibrary(asset.id) && <AssetDetails asset={asset} />}
        <AssetFacts asset={asset} />
        <div className="modal-actions">
          <button
            type="button"
            className="button primary"
            data-autofocus
            disabled={problem !== undefined}
            onClick={() => {
              addAsset(asset);
              close();
            }}
          >
            <Plus size={16} aria-hidden="true" />
            Add to scene
          </button>
        </div>
      </div>
    </div>
  );
}

function TextureImage({ asset }: { asset: TextureAsset }) {
  const problem = useFileProblem(asset);
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (problem) return;
    let address: string | null = null;
    let isActive = true;
    loadBundle(asset.fileHash).then(
      (bundle) => {
        if (!isActive || !bundle) return;
        address = URL.createObjectURL(bundle.files[0].data);
        setUrl(address);
      },
      () => {},
    );
    return () => {
      isActive = false;
      setUrl(null);
      if (address) URL.revokeObjectURL(address);
    };
  }, [asset.fileHash, problem]);

  if (problem) {
    return (
      <div className="asset-stage asset-stage-problem" role="alert">
        <p>
          {problem === "missing"
            ? "The file of this image is not in this browser."
            : "The stored file of this image is damaged."}
        </p>
        <button
          type="button"
          className="button"
          onClick={() => void askRelinkAsset(asset.id, asset.name)}
        >
          <FileSearch size={16} aria-hidden="true" />
          Find file
        </button>
      </div>
    );
  }
  return (
    <div className="asset-stage" data-background="checks">
      {url && <img src={url} alt={asset.name} />}
    </div>
  );
}

function TextureContent({ asset }: { asset: TextureAsset }) {
  const problem = useFileProblem(asset);
  const hasSelection = useEditor((state) => state.selectedIds.length > 0);
  const { texture, fileName, format, size, createdAt, modifiedAt } = asset;

  return (
    <div className="asset-columns">
      <div className="asset-preview">
        <TextureImage asset={asset} />
        {isLargeTexture(texture) && (
          <p className="warning-text" role="note">
            This is a very large image. It needs{" "}
            {formatSize(textureMemory(texture))} of graphics memory, and some
            graphics cards make it smaller. The file itself is not changed.
          </p>
        )}
      </div>
      <div className="asset-details">
        {useIsInLibrary(asset.id) && <AssetDetails asset={asset} />}
        <FactList
          facts={[
            ["File", `${fileName}, ${format.toUpperCase()}, ${formatSize(size)}`],
            ["Size", `${texture.width} × ${texture.height} pixels`],
            ["Graphics memory", formatSize(textureMemory(texture))],
            ["Added", formatFullDate(createdAt)],
            ["Changed", formatFullDate(modifiedAt)],
          ]}
        />
        {!hasSelection && (
          <p className="hint">Select an object to use this image on it.</p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="button primary"
            data-autofocus
            disabled={problem !== undefined || !hasSelection}
            onClick={() => {
              void applyLibraryTexture(asset);
              close();
            }}
          >
            <Check size={16} aria-hidden="true" />
            Use as base color
          </button>
        </div>
      </div>
    </div>
  );
}

/** The preview studio with all details of one asset. */
export default function AssetDialog() {
  const openId = useAssets((state) => state.openId);
  const asset = useAsset(openId);
  const hasSelection = useEditor((state) => state.selectedIds.length > 0);
  if (!asset) return null;

  return (
    <Modal
      key={asset.id}
      title={asset.name}
      className="asset-dialog"
      onClose={close}
    >
      {asset.type === "model" && <ModelContent asset={asset} />}
      {asset.type === "texture" && <TextureContent asset={asset} />}
      {asset.type === "material" && (
        <MaterialAssetEditor asset={asset}>
          {!hasSelection && (
            <p className="hint">Select an object to use this material on it.</p>
          )}
          <div className="modal-actions">
            <button
              type="button"
              className="button primary"
              data-autofocus
              disabled={!hasSelection}
              onClick={() => {
                // Closing first saves the last changes.
                close();
                applyLibraryMaterial(asset.id);
              }}
            >
              <Check size={16} aria-hidden="true" />
              Use on selection
            </button>
          </div>
        </MaterialAssetEditor>
      )}
    </Modal>
  );
}
