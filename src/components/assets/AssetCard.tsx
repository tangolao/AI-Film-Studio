import {
  Bone,
  Copy,
  EllipsisVertical,
  Eye,
  FileSearch,
  Film,
  Globe,
  PaintBucket,
  Pencil,
  Plus,
  SunMedium,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import type { DragEvent, MouseEvent } from "react";
import {
  applyLibraryMaterial,
  applyLibraryTexture,
  askDeleteAsset,
  askRelinkAsset,
  askRenameAsset,
} from "../../assets/assetActions";
import { duplicateAsset } from "../../assets/library";
import { hasFile, type AssetRecord } from "../../assets/types";
import type { MenuEntry } from "../../commands/types";
import { applyLighting, setWorldImage } from "../../lighting/actions";
import { addAsset } from "../../scene/actions";
import { useAssets, useFileProblem } from "../../store/useAssetStore";
import { useUi } from "../../store/useUiStore";
import { setDraggedClip } from "../../sequence/clipDrag";
import { contextMenu, openMenuBelow } from "../../utils/contextMenu";
import { ASSET_DRAG_TYPE } from "../../utils/droppedFiles";
import { formatSize } from "../../utils/formatSize";
import AssetThumbnail from "./AssetThumbnail";
import { assetKind } from "./categories";
import ClipChips from "./ClipChips";

/** What the button on the card does with an asset. */
function mainAction(asset: AssetRecord) {
  if (asset.type === "model") {
    return { label: "Add to scene", Icon: Plus, run: () => addAsset(asset) };
  }
  if (asset.type === "hdri") {
    return {
      label: "Use as environment",
      Icon: Globe,
      run: () => setWorldImage(asset.id),
    };
  }
  if (asset.type === "lighting") {
    return {
      label: "Use lighting",
      Icon: SunMedium,
      run: async () => void (await applyLighting(asset.setup, asset.name)),
    };
  }
  if (asset.type === "material") {
    return {
      label: "Use on selection",
      Icon: PaintBucket,
      run: () => applyLibraryMaterial(asset.id),
    };
  }
  return {
    label: "Use as base color",
    Icon: PaintBucket,
    run: () => applyLibraryTexture(asset),
  };
}

function assetMenu(asset: AssetRecord, hasProblem: boolean): MenuEntry[] {
  const { id, name } = asset;
  return [
    {
      ...mainAction(asset),
      isDisabled: () => hasProblem,
    },
    {
      label: "Preview and details",
      Icon: Eye,
      run: () => useAssets.getState().setOpen(id),
    },
    "separator",
    { label: "Rename", Icon: Pencil, run: () => askRenameAsset(id) },
    {
      label: "Duplicate entry",
      Icon: Copy,
      run: () =>
        duplicateAsset(id).catch(() =>
          useUi.getState().notify(`${name} was not duplicated.`),
        ),
    },
    ...(hasProblem
      ? [
          {
            label: "Find file",
            Icon: FileSearch,
            run: () => askRelinkAsset(id, name),
          },
        ]
      : []),
    "separator",
    { label: "Delete", Icon: Trash2, run: () => askDeleteAsset(id) },
  ];
}

export default function AssetCard({ asset }: { asset: AssetRecord }) {
  const { id, name } = asset;
  const model = asset.type === "model" ? asset.model : null;
  const action = mainAction(asset);
  const problem = useFileProblem(asset);
  const menu = assetMenu(asset, problem !== undefined);
  const open = () => useAssets.getState().setOpen(id);

  function startDrag(event: DragEvent) {
    event.dataTransfer.setData(ASSET_DRAG_TYPE, id);
    event.dataTransfer.effectAllowed = "copy";
    if (model?.clips.length) setDraggedClip({ assetId: id, clip: null });
  }

  return (
    <li
      className="asset-card"
      draggable={!problem}
      onDragStart={startDrag}
      onDragEnd={() => setDraggedClip(null)}
      onContextMenu={contextMenu(name, menu)}
    >
      {/* The name button does the same for the keyboard. */}
      <div className="asset-picture" aria-hidden="true" onClick={open}>
        <AssetThumbnail asset={asset} />
        <span className="asset-badges">
          {!!model?.clips.length && <Film size={12} />}
          {!!model?.skeletons.length && <Bone size={12} />}
        </span>
      </div>
      <div className="asset-text">
        <button type="button" className="asset-name" title={name} onClick={open}>
          {name}
        </button>
        {problem ? (
          <span className="asset-problem">
            <TriangleAlert size={12} aria-hidden="true" />
            {problem === "missing" ? "File missing" : "File damaged"}
          </span>
        ) : (
          <span>
            {assetKind(asset)}
            {hasFile(asset) && (
              <span className="asset-size">, {formatSize(asset.size)}</span>
            )}
            {!!model?.clips.length && (
              <span className="visually-hidden">, animated</span>
            )}
          </span>
        )}
        {asset.type === "model" && !problem && asset.model.clips.length > 0 && (
          <ClipChips asset={asset} />
        )}
      </div>
      <div className="asset-buttons">
        {problem ? (
          <button
            type="button"
            className="row-button"
            aria-label={`Find the file of ${name}`}
            data-tooltip="Find file"
            onClick={() => void askRelinkAsset(id, name)}
          >
            <FileSearch size={14} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="row-button"
            aria-label={`${action.label}: ${name}`}
            data-tooltip={action.label}
            onClick={() => void action.run()}
          >
            <action.Icon size={15} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className="row-button"
          aria-label={`More actions for ${name}`}
          aria-haspopup="menu"
          data-tooltip="More actions"
          onClick={(event: MouseEvent<HTMLButtonElement>) =>
            openMenuBelow(event.currentTarget, name, menu)
          }
        >
          <EllipsisVertical size={14} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
