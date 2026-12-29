import { facialTargets, modelSize } from "../../assets/analyzeModel";
import type { ModelAsset } from "../../assets/types";
import { formatFullDate } from "../../utils/formatDate";
import {
  formatLength,
  formatNumber,
  formatSize,
} from "../../utils/formatSize";

const MAX_NAMES = 12;

function names(list: string[]) {
  const shown = list.slice(0, MAX_NAMES).join(", ");
  const rest = list.length - MAX_NAMES;
  return rest > 0 ? `${shown}, and ${rest} more` : shown;
}

/** What the studio found in the model file. */
export default function AssetFacts({ asset }: { asset: ModelAsset }) {
  const { model, format, size, fileName, createdAt, modifiedAt } = asset;
  const { x, y, z } = modelSize(model);
  const { materials, textures, clips, skeletons, missingFiles } = model;
  const morphs = [...new Set(model.morphTargets.flatMap((item) => item.names))];
  const faces = facialTargets(model);
  const bones = skeletons.reduce((sum, item) => sum + item.bones.length, 0);

  const facts: [string, string][] = [
    ["File", `${fileName}, ${format.toUpperCase()}, ${formatSize(size)}`],
    ["Size", `${formatLength(x)} × ${formatLength(y)} × ${formatLength(z)}`],
    [
      "Geometry",
      `${formatNumber(model.meshes)} meshes, ${formatNumber(model.triangles)} triangles, ${formatNumber(model.vertices)} points`,
    ],
    [
      "Materials",
      materials.length > 0
        ? names(materials.map((item) => item.name || item.type))
        : "None",
    ],
    [
      "Textures",
      textures.length > 0
        ? names(
            textures.map(
              (item) => `${item.name || "Texture"} ${item.width} × ${item.height}`,
            ),
          )
        : "None",
    ],
    [
      "Clips",
      clips.length > 0
        ? names(
            clips.map((clip) => `${clip.name} (${clip.duration.toFixed(1)} s)`),
          )
        : "None",
    ],
    [
      "Skeleton",
      skeletons.length > 0
        ? `${bones} bones in ${skeletons.length} ${skeletons.length === 1 ? "skeleton" : "skeletons"}`
        : "None",
    ],
    ["Shape targets", morphs.length > 0 ? names(morphs) : "None"],
  ];
  if (faces.length > 0) facts.push(["Face shapes", names(faces)]);
  if (missingFiles.length > 0) {
    facts.push(["Missing files", names(missingFiles)]);
  }
  facts.push(
    ["Added", formatFullDate(createdAt)],
    ["Changed", formatFullDate(modifiedAt)],
  );

  return <FactList facts={facts} />;
}

export function FactList({ facts }: { facts: [string, string][] }) {
  return (
    <dl className="asset-facts">
      {facts.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
