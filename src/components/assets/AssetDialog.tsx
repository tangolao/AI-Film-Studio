import { Check, FileSearch, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  applyLibraryMaterial,
  applyLibraryTexture,
  askRelinkAsset,
} from "../../assets/assetActions";
import { isLargeTexture, textureMemory } from "../../assets/imageFile";
import { loadBundle } from "../../assets/library";
import type {
  HdriAsset,
  LightingAsset,
  ModelAsset,
  TextureAsset,
} from "../../assets/types";
import { applyLighting, setWorldImage } from "../../lighting/actions";
import { LARGE_HDRI_WIDTH } from "../../lighting/hdri";
import { hdriSetup } from "../../lighting/presets";
import { addAsset } from "../../scene/actions";
import { useAsset, useAssets, useFileProblem } from "../../store/useAssetStore";
import { useEditor } from "../../store/useEditorStore";
import { formatFullDate } from "../../utils/formatDate";
import { formatSize } from "../../utils/formatSize";
import LightingPreview from "../lighting/LightingPreview";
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

/** Lights the example objects with an HDR image. */
function HdriContent({ asset }: { asset: HdriAsset }) {
  const problem = useFileProblem(asset);
  const { id, texture, fileName, format, size, createdAt } = asset;
  const setup = useMemo(() => hdriSetup(id), [id]);

  return (
    <div className="asset-columns">
      <div className="asset-preview">
        {problem ? (
          <div className="asset-stage asset-stage-problem" role="alert">
            <p>
              {problem === "missing"
                ? "The file of this image is not in this browser."
                : "The stored file of this image is damaged."}
            </p>
            <button
              type="button"
              className="button"
              onClick={() => void askRelinkAsset(id, asset.name)}
            >
              <FileSearch size={16} aria-hidden="true" />
              Find file
            </button>
          </div>
        ) : (
          <LightingPreview setup={setup} />
        )}
        {texture.width > LARGE_HDRI_WIDTH && (
          <p className="warning-text" role="note">
            This image needs about{" "}
            {formatSize(texture.width * texture.height * 8)} of graphics memory.
            A width of 4096 pixels is enough for most scenes.
          </p>
        )}
      </div>
      <div className="asset-details">
        {useIsInLibrary(id) && <AssetDetails asset={asset} />}
        <FactList
          facts={[
            ["File", `${fileName}, ${format.toUpperCase()}, ${formatSize(size)}`],
            ["Size", `${texture.width} × ${texture.height} pixels`],
            ["Added", formatFullDate(createdAt)],
          ]}
        />
        <div className="modal-actions">
          <button
            type="button"
            className="button primary"
            data-autofocus
            disabled={problem !== undefined}
            onClick={() => {
              setWorldImage(id);
              close();
            }}
          >
            <Check size={16} aria-hidden="true" />
            Use as environment
          </button>
        </div>
      </div>
    </div>
  );
}

function LightingContent({ asset }: { asset: LightingAsset }) {
  const { lights, world } = asset.setup;
  return (
    <div className="asset-columns">
      <div className="asset-preview">
        <LightingPreview setup={asset.setup} />
      </div>
      <div className="asset-details">
        {useIsInLibrary(asset.id) && <AssetDetails asset={asset} />}
        <FactList
          facts={[
            ["Lights", lights.map(({ name }) => name).join(", ") || "None"],
            ["Sun", world.sun.enabled ? "On" : "Off"],
            ["Added", formatFullDate(asset.createdAt)],
          ]}
        />
        <div className="modal-actions">
          <button
            type="button"
            className="button primary"
            data-autofocus
            onClick={() => {
              close();
              void applyLighting(asset.setup, asset.name);
            }}
          >
            <Check size={16} aria-hidden="true" />
            Use lighting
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
      {asset.type === "hdri" && <HdriContent asset={asset} />}
      {asset.type === "lighting" && <LightingContent asset={asset} />}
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
