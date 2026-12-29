import { useDeferredValue, useState } from "react";
import type { DragEvent } from "react";
import { LayoutGrid, List, PackageOpen, Search, Upload } from "lucide-react";
import {
  addStarterAssets,
  chooseModels,
  importAnyFiles,
} from "../../assets/assetActions";
import {
  assetCategories,
  plannedCategories,
  type AssetCategory,
  type AssetRecord,
} from "../../assets/types";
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
import { categoryName } from "./categories";

const sortNames: Record<AssetSort, string> = {
  name: "Name",
  newest: "Newest",
  largest: "Largest",
};

const compare: Record<
  AssetSort,
  (a: AssetRecord, b: AssetRecord) => number
> = {
  name: (a, b) => a.name.localeCompare(b.name),
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  largest: (a, b) => b.size - a.size,
};

function matches(asset: AssetRecord, search: string) {
  const { name, category, description, fileName, tags } = asset;
  const text = [name, category, description, fileName, ...tags]
    .join(" ")
    .toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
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
        Drop GLB or GLTF files here, or start with the simple models that come
        with the studio.
      </p>
      <button
        type="button"
        className="button primary"
        onClick={() => void chooseModels()}
      >
        Import models
      </button>
      <button
        type="button"
        className="button"
        onClick={() => void addStarterAssets()}
      >
        Add starter models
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
  const [category, setCategory] = useState<AssetCategory | "all">("all");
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
        (category === "all" || asset.category === category) &&
        (activeTag === "" || asset.tags.includes(activeTag)) &&
        matches(asset, query),
    )
    .sort(compare[assetSort]);
  const countOf = (item: AssetCategory) =>
    all.filter((asset) => asset.category === item).length;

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
                setCategory(event.target.value as AssetCategory | "all")
              }
            >
              <option value="all">All categories</option>
              {assetCategories.map((item) => (
                <option key={item} value={item}>
                  {categoryName(item)} ({countOf(item)})
                </option>
              ))}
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
