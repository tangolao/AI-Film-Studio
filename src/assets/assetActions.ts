import { isProjectFile, readProjectFile } from "../project/files";
import { addAsset } from "../scene/actions";
import type { Vector } from "../scene/types";
import { storageMessage } from "../storage/database";
import { useAssets } from "../store/useAssetStore";
import { useLayout } from "../store/useLayoutStore";
import { useUi } from "../store/useUiStore";
import { chooseFiles } from "../utils/chooseFiles";
import { toImportFiles } from "../utils/droppedFiles";
import type { ImportFile } from "./bundle";
import {
  deleteAsset,
  importBundles,
  importFiles,
  relinkAsset,
  updateAsset,
  type ImportResult,
} from "./library";
import { starterAssets, starterAuthor, starterLicense } from "./starter/catalog";
import type { AssetId } from "./types";

/* Library actions with questions and messages for the user. */

const MODEL_FILES =
  ".glb,.gltf,.bin,.png,.jpg,.jpeg,.webp,.avif,model/gltf-binary,model/gltf+json";

function notify(text: string) {
  useUi.getState().notify(text);
}

/** Opens the library, where the progress and problems are visible. */
export function showLibrary() {
  const { setSceneTab, collapsed, toggle } = useLayout.getState();
  setSceneTab("assets");
  if (collapsed.scene) toggle("scene");
}

function describeResult({ added, existing, failed }: ImportResult) {
  const parts: string[] = [];
  if (added.length === 1) parts.push(`Imported ${added[0].name}`);
  if (added.length > 1) parts.push(`Imported ${added.length} models`);
  if (existing.length === 1) {
    parts.push(`${existing[0].name} is already in the library`);
  }
  if (existing.length > 1) {
    parts.push(`${existing.length} models are already in the library`);
  }
  if (failed > 0) {
    parts.push(`${failed} could not be imported`);
  }
  const incomplete = added.filter((item) => item.model.missingFiles.length > 0);
  if (incomplete.length > 0) {
    parts.push(
      `${incomplete.map((item) => item.name).join(", ")} has missing textures`,
    );
  }
  return parts.join(". ");
}

/**
 * Imports files from the file window or from a drop. With a place, the models
 * also go into the scene.
 */
export async function importAnyFiles(files: ImportFile[], place?: Vector) {
  if (files.length === 0) return;
  const hasModel = files.some(({ path }) => /\.(glb|gltf)$/i.test(path));
  const [first] = files;
  if (!hasModel && isProjectFile(first.path)) {
    await readProjectFile(new File([first.data], first.path));
    return;
  }
  if (!hasModel) {
    notify("Choose a GLB or GLTF file. Add the textures of a GLTF file too.");
    return;
  }

  showLibrary();
  const result = await importFiles(files);
  if (place) {
    [...result.added, ...result.existing].forEach((asset, index) =>
      addAsset(asset, [place[0] + index * 2, place[1], place[2]]),
    );
  }
  notify(describeResult(result));
}

export async function chooseModels() {
  await importAnyFiles(toImportFiles(await chooseFiles(MODEL_FILES, true)));
}

/** Imports the models that come with the studio, through the normal import. */
export async function addStarterAssets() {
  showLibrary();
  try {
    const bundles = await Promise.all(
      starterAssets.map(async ({ file, ...details }) => {
        const response = await fetch(
          `${import.meta.env.BASE_URL}models/starter/${file}`,
        );
        if (!response.ok) throw new Error(`${file} was not found.`);
        return {
          bundle: {
            main: file,
            files: [{ path: file, data: await response.blob() }],
          },
          details: {
            ...details,
            source: {
              origin: "starter" as const,
              author: starterAuthor,
              license: starterLicense,
              url: "",
            },
          },
        };
      }),
    );
    notify(describeResult(await importBundles(bundles)));
  } catch (error) {
    notify(`The starter models could not be loaded. ${storageMessage(error)}`);
  }
}

export async function askRenameAsset(id: AssetId) {
  const asset = useAssets.getState().records[id];
  if (!asset) return;
  const answer = await useUi.getState().ask({
    title: "Rename asset",
    text: "",
    input: { label: "Asset name", value: asset.name },
    actions: [{ id: "save", label: "Rename", isPrimary: true }],
  });
  if (answer) await saveDetails(id, { name: answer.text.trim() });
}

export async function saveDetails(...change: Parameters<typeof updateAsset>) {
  try {
    await updateAsset(...change);
  } catch (error) {
    notify(`The change was not saved. ${storageMessage(error)}`);
  }
}

export async function askDeleteAsset(id: AssetId) {
  const asset = useAssets.getState().records[id];
  if (!asset) return;
  const { ask } = useUi.getState();
  const answer = await ask({
    title: `Delete ${asset.name}?`,
    text: "This deletes the asset from the library in this browser. You cannot undo it. Your original file on the computer stays.",
    actions: [{ id: "delete", label: "Delete asset", isDanger: true }],
  });
  if (answer?.action !== "delete") return;

  try {
    await deleteAsset(id);
    if (useAssets.getState().openId === id) useAssets.getState().setOpen(null);
    notify(`Deleted ${asset.name}`);
  } catch (error) {
    await ask({
      title: `${asset.name} was not deleted`,
      text: `${storageMessage(error)} Assets stay in the library while a project, a backup, or an undo step needs them.`,
      actions: [],
      cancelLabel: "Close",
    });
  }
}

/** Lets the user find the file of a missing or damaged asset. */
export async function askRelinkAsset(id: AssetId, name: string) {
  const files = toImportFiles(await chooseFiles(MODEL_FILES, true));
  if (files.length === 0) return;
  try {
    notify(`Checking the file for ${name}`);
    let result = await relinkAsset(id, files);
    if (result === "different") {
      const answer = await useUi.getState().ask({
        title: "This is a different file",
        text: `It does not have the same content as the original file of ${name}. Every scene that uses ${name} would show the new file.`,
        actions: [{ id: "use", label: "Use this file" }],
      });
      if (!answer) return;
      result = await relinkAsset(id, files, true);
    }
    notify(result === "restored" ? `Restored ${name}` : `Replaced ${name}`);
  } catch (error) {
    notify(`${name} was not restored. ${storageMessage(error)}`);
  }
}
