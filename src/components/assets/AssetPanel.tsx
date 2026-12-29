import { useDeferredValue, useState } from "react";
import type { DragEvent } from "react";
import { LayoutGrid, List, PackageOpen, Search, Upload } from "lucide-react";
import {
  addStarterAssets,
  addStarterMaterials,
  chooseModels,
  importAnyFiles,
} from "../../assets/assetActions";
import {
  assetCategories,
  plannedCategories,
  hasFile,
  type AssetRecord,
} from "../../assets/types";
import { materialGroups } from "../../materials/types";
import { useAssets } from "../../store/useAssetStore";
import {
  assetSorts,
  usePreferences,
  type AssetSort,
} from "../../store/usePreferencesStore";
import { readDroppedFiles } from "../../utils/droppedFiles";
import { formatSize } from "../../utils/formatSize";
import CommandButton from "../controls/CommandButton";
import AssetCard from "./AssetCard";
import ImportJobs from "./ImportJobs";
import { assetKind, categoryName } from "./categories";

const sortNames: Record<AssetSort, string> = {
  name: "Name",
  newest: "Newest",
  largest: "Largest",
};

const sizeOf = (asset: AssetRecord) => (hasFile(asset) ? asset.size : 0);

const compare: Record<
  AssetSort,
  (a: AssetRecord, b: AssetRecord) => number
> = {
  name: (a, b) => a.name.localeCompare(b.name),
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  largest: (a, b) => sizeOf(b) - sizeOf(a),
};

function matches(asset: AssetRecord, search: string) {
  const { name, description, tags } = asset;
  const fileName = hasFile(asset) ? asset.fileName : "";
  const text = [name, assetKind(asset), description, fileName, ...tags]
    .join(" ")
    .toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** A category of models, a group of materials, or a type of asset. */
function isInCategory(asset: AssetRecord, category: string) {
  if (category === "all" || category === asset.type) return true;
  if (asset.type === "model") return asset.category === category;
  return asset.type === "material" && `material:${asset.group}` === category;
}

function StorageLine({ count }: { count: number }) {
  const { used, free } = useAssets((state) => state.storage);
  return (
    <p className="asset-storage">
      {count} {count === 1 ? "asset" : "assets"}, {formatSize(used)}
      {free !== null && ` used, ${formatSize(free)} free`}
    </p>
  );
}

function EmptyLibrary() {
  return (
    <div className="asset-empty">
      <PackageOpen size={28} aria-hidden="true" />
      <p>
        Drop models or images here, or start with the simple models and
        materials that come with the studio.
      </p>
      <button
        type="button"
        className="button primary"
        onClick={() => void chooseModels()}
      >
        Import files
      </button>
      <button
        type="button"
        className="button"
        onClick={() => void addStarterAssets()}
      >
        Add starter models
      </button>
      <button
        type="button"
        className="button"
        onClick={() => void addStarterMaterials()}
      >
        Add starter materials
      </button>
    </div>
  );
}

export default function AssetPanel() {
  const records = useAssets((state) => state.records);
  const failure = useAssets((state) => state.failure);
  const isImporting = useAssets((state) => state.jobs.length > 0);
  const { assetView, assetSort, setAssetView, setAssetSort } = usePreferences();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [tag, setTag] = useState("");
  const [isDropping, setDropping] = useState(false);
  const query = useDeferredValue(search);

  const all = Object.values(records);
  const tags = [...new Set(all.flatMap((asset) => asset.tags))].sort();
  // A tag can disappear when its last asset changes.
  const activeTag = tags.includes(tag) ? tag : "";
  const shown = all
    .filter(
      (asset) =>
        isInCategory(asset, category) &&
        (activeTag === "" || asset.tags.includes(activeTag)) &&
        matches(asset, query),
    )
    .sort(compare[assetSort]);
  const countOf = (item: string) =>
    all.filter((asset) => isInCategory(asset, item)).length;

  function handleDrag(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDropping(true);
  }

  async function handleDrop(event: DragEvent) {
    setDropping(false);
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    await importAnyFiles(await readDroppedFiles(event.dataTransfer));
  }

  return (
    <div
      className="asset-panel"
      data-dropping={isDropping || undefined}
      onDragOver={handleDrag}
      onDragLeave={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node && event.currentTarget.contains(next))) {
          setDropping(false);
        }
      }}
      onDrop={(event) => void handleDrop(event)}
    >
      {failure && (
        <p className="hint" role="alert">
          The library is not available. {failure}
        </p>
      )}
      {all.length > 0 && (
        <>
          <div className="search-row">
            <label className="search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search assets"
                placeholder="Search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <CommandButton id="assets.import" />
          </div>
          <div className="asset-filters">
            <select
              aria-label="Category"
              value={category}
              onChange={(event) =>
                setCategory(event.target.value)
              }
            >
              <option value="all">All categories</option>
              <optgroup label="Models">
                <option value="model">All models ({countOf("model")})</option>
                {assetCategories.map((item) => (
                  <option key={item} value={item}>
                    {categoryName(item)} ({countOf(item)})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Materials">
                <option value="material">
                  All materials ({countOf("material")})
                </option>
                {materialGroups.map((item) => (
                  <option key={item} value={`material:${item}`}>
                    {categoryName(item)} ({countOf(`material:${item}`)})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Images">
                <option value="texture">Textures ({countOf("texture")})</option>
                <option value="hdri">HDR images ({countOf("hdri")})</option>
              </optgroup>
              <optgroup label="Light">
                <option value="lighting">
                  Saved lighting ({countOf("lighting")})
                </option>
              </optgroup>
              <optgroup label="Not available yet">
                {plannedCategories.map((item) => (
                  <option key={item} disabled>
                    {categoryName(item)}
                  </option>
                ))}
              </optgroup>
            </select>
            <select
              aria-label="Tag"
              value={activeTag}
              disabled={tags.length === 0}
              onChange={(event) => setTag(event.target.value)}
            >
              <option value="">All tags</option>
              {tags.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              aria-label="Sort by"
              value={assetSort}
              onChange={(event) =>
                setAssetSort(event.target.value as AssetSort)
              }
            >
              {assetSorts.map((item) => (
                <option key={item} value={item}>
                  {sortNames[item]}
                </option>
              ))}
            </select>
            <div className="button-group">
              <button
                type="button"
                className="button icon-button"
                aria-label="Grid view"
                aria-pressed={assetView === "grid"}
                data-tooltip="Grid view"
                onClick={() => setAssetView("grid")}
              >
                <LayoutGrid size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="button icon-button"
                aria-label="List view"
                aria-pressed={assetView === "list"}
                data-tooltip="List view"
                onClick={() => setAssetView("list")}
              >
                <List size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}
      {category.startsWith("material") && (
        <div className="asset-actions">
          <CommandButton id="assets.newMaterial" text="New material" />
          <CommandButton id="assets.starterMaterials" text="Add starters" />
        </div>
      )}
      {category === "lighting" && (
        <div className="asset-actions">
          <CommandButton id="lighting.save" text="Save lighting" />
          <CommandButton id="lighting.studio" text="Presets" />
        </div>
      )}
      <ImportJobs />
      {all.length === 0 && !isImporting && !failure && <EmptyLibrary />}
      {all.length > 0 && shown.length === 0 && (
        <p className="hint">No asset matches these filters.</p>
      )}
      <ul className="asset-list" data-view={assetView} aria-label="Assets">
        {shown.map((asset) => (
          <AssetCard key={asset.id} asset={asset} />
        ))}
      </ul>
      {all.length > 0 && <StorageLine count={all.length} />}
      {isDropping && (
        <div className="asset-drop" aria-hidden="true">
          <Upload size={22} />
          Drop to import
        </div>
      )}
    </div>
  );
}
