import { isProjectFile, readProjectFile } from "../project/files";
import {
  applyMaterial,
  hasMaterials,
  largerParts,
  selectedTargets,
  setMaterialTexture,
  shareMaterialOf,
  withLibraryTextures,
} from "../materials/actions";
import { inheritedStyle, type MaterialTarget } from "../materials/changes";
import {
  describeParts,
  originalOfPart,
  type ModelParts,
} from "../materials/parts";
import {
  materialPresets,
  presetStyle,
  starterTextures,
  type StarterTexture,
} from "../materials/presets";
import { LARGE_HDRI_WIDTH } from "../lighting/hdri";
import { primitiveParts } from "../materials/primitives";
import {
  blankStyle,
  createTextureSettings,
  originalStyle,
} from "../materials/style";
import type { MaterialStyle } from "../materials/types";
import { addAsset } from "../scene/actions";
import type { SceneObject, Vector } from "../scene/types";
import { storageMessage } from "../storage/database";
import { findAsset, useAssets } from "../store/useAssetStore";
import { useLayout } from "../store/useLayoutStore";
import { useScene } from "../store/useSceneStore";
import { useUi } from "../store/useUiStore";
import { chooseFiles } from "../utils/chooseFiles";
import { toImportFiles } from "../utils/droppedFiles";
import type { ImportFile } from "./bundle";
import { isLargeTexture } from "./imageFile";
import {
  createMaterialAsset,
  deleteAsset,
  importFiles,
  importTextures,
  relinkAsset,
  updateAsset,
  type ImportResult,
} from "./library";
import { acquireModel, releaseModel } from "./modelCache";
import {
  starterAssets,
  starterAuthor,
  starterTextureLicense,
} from "./starter/catalog";
import { importStarterModels, loadPublicFile } from "./starterFiles";
import { renderMaterialThumbnail } from "./thumbnail";
import type { AssetId, AssetRecord, HdriAsset, TextureAsset } from "./types";

/* Library actions with questions and messages for the user. */

const MODEL_FILES =
  ".glb,.gltf,.bin,.png,.jpg,.jpeg,.webp,.avif,.hdr,.exr,model/gltf-binary,model/gltf+json";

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
  if (added.length > 1) parts.push(`Imported ${added.length} files`);
  if (existing.length === 1) {
    parts.push(`${existing[0].name} is already in the library`);
  }
  if (existing.length > 1) {
    parts.push(`${existing.length} files are already in the library`);
  }
  if (failed > 0) {
    parts.push(`${failed} could not be imported`);
  }
  const incomplete = added.filter(
    (item) => item.type === "model" && item.model.missingFiles.length > 0,
  );
  const large = added.filter(
    (item) =>
      (item.type === "texture" && isLargeTexture(item.texture)) ||
      (item.type === "hdri" && item.texture.width > LARGE_HDRI_WIDTH),
  );
  if (large.length > 0) {
    parts.push(
      `${large.map((item) => item.name).join(", ")} needs a lot of graphics memory`,
    );
  }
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
  const canImport = files.some(({ path }) =>
    /\.(glb|gltf|png|jpe?g|webp|hdr|exr)$/i.test(path),
  );
  const [first] = files;
  if (!canImport && isProjectFile(first.path)) {
    await readProjectFile(new File([first.data], first.path));
    return;
  }
  if (!canImport) {
    notify("Choose a GLB or GLTF model, a PNG, JPEG, or WebP image, or an HDR or EXR environment.");
    return;
  }

  showLibrary();
  const result = await importFiles(files);
  if (place) {
    const models = [...result.added, ...result.existing].filter(
      (asset) => asset.type === "model",
    );
    models.forEach((asset, index) =>
      addAsset(asset, [place[0] + index * 2, place[1], place[2]]),
    );
  }
  notify(describeResult(result));
}

export async function chooseModels() {
  await importAnyFiles(toImportFiles(await chooseFiles(MODEL_FILES, true)));
}

const IMAGE_FILES = ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";

/** Lets the user choose an image for a texture slot. */
export async function chooseTexture(): Promise<TextureAsset | null> {
  const files = toImportFiles(await chooseFiles(IMAGE_FILES));
  if (files.length === 0) return null;
  const result = await importFiles(files);
  notify(describeResult(result));
  const asset = result.added[0] ?? result.existing[0];
  if (result.failed > 0) showLibrary();
  return asset?.type === "texture" ? asset : null;
}

/** Lets the user choose an HDR image for the light around the scene. */
export async function chooseHdri(): Promise<HdriAsset | null> {
  const files = toImportFiles(await chooseFiles(".hdr,.exr"));
  if (files.length === 0) return null;
  const result = await importFiles(files);
  notify(describeResult(result));
  const asset = result.added[0] ?? result.existing[0];
  if (result.failed > 0) showLibrary();
  return asset?.type === "hdri" ? asset : null;
}

/* Materials */

function needSelection() {
  notify("Select an object with a material first.");
}

/** Gives the selected objects a copy of a library material. */
export function applyLibraryMaterial(id: AssetId, targets = selectedTargets()) {
  const asset = useAssets.getState().records[id];
  if (asset?.type !== "material") return;
  if (applyMaterial(targets, asset.style, asset.name)) {
    notify(`Applied ${asset.name}`);
  } else needSelection();
}

/** Uses an image as the base color of a part of an object. */
export async function applyLibraryTexture(
  asset: TextureAsset,
  [target] = selectedTargets().slice(-1),
) {
  const object = target && useScene.getState().objects[target.objectId];
  if (!object || !hasMaterials(object)) {
    needSelection();
    return;
  }
  setMaterialTexture(
    target,
    await loadParts(object),
    "color",
    createTextureSettings(asset.id),
  );
}

async function loadParts(object: SceneObject): Promise<ModelParts | null> {
  if (object.geometry) return primitiveParts(object.geometry);
  const model = object.asset ? findAsset(object.asset.id) : undefined;
  if (model?.type !== "model") return null;
  try {
    return describeParts((await acquireModel(model.fileHash)).scene);
  } catch {
    return null;
  } finally {
    releaseModel(model.fileHash);
  }
}

export async function createNewMaterial() {
  showLibrary();
  try {
    const { id } = await createMaterialAsset({
      name: "New material",
      style: blankStyle("standard"),
    });
    useAssets.getState().setOpen(id);
  } catch (error) {
    notify(`The material was not made. ${storageMessage(error)}`);
  }
}

export async function saveMaterialStyle(id: AssetId, style: MaterialStyle) {
  await saveDetails(id, { style }, await renderMaterialThumbnail(style));
}

/** Saves the material of a part, so other projects can use it. */
export async function askSaveMaterial(
  target: MaterialTarget,
  parts: ModelParts | null,
) {
  const scene = useScene.getState();
  const own = inheritedStyle(scene, target, largerParts(target.part, parts));
  const original = parts && originalOfPart(parts, target.part);
  const style = own?.style ?? originalStyle;
  const isPainted = original?.hasPaint && style.base === "original";
  const answer = await useUi.getState().ask({
    title: "Save as library material",
    text: isPainted
      ? "The colors that are painted on this model stay with the model. The saved material has one color."
      : "",
    input: {
      label: "Material name",
      value: own?.name ?? original?.name ?? "Material",
    },
    actions: [{ id: "save", label: "Save material", isPrimary: true }],
  });
  if (!answer) return;
  try {
    const asset = await createMaterialAsset({
      name: answer.text.trim(),
      style: await withLibraryTextures(target, style, parts),
    });
    notify(`Saved ${asset.name} in the library`);
  } catch (error) {
    notify(`The material was not saved. ${storageMessage(error)}`);
  }
}

/** Makes the material of a part available to other objects of the project. */
export async function askShareMaterial(
  target: MaterialTarget,
  parts: ModelParts | null,
) {
  const own = inheritedStyle(
    useScene.getState(),
    target,
    largerParts(target.part, parts),
  );
  const original = parts && originalOfPart(parts, target.part);
  const answer = await useUi.getState().ask({
    title: "Share this material",
    text: "Other objects can choose a shared material. A change then shows on all of them.",
    input: {
      label: "Material name",
      value: own?.name ?? original?.name ?? "Material",
    },
    actions: [{ id: "share", label: "Share material", isPrimary: true }],
  });
  if (answer) shareMaterialOf(target, answer.text.trim());
}

/** Adds the starter materials and their images to the library. */
export async function addStarterMaterials() {
  showLibrary();
  const source = {
    origin: "starter" as const,
    author: starterAuthor,
    license: starterTextureLicense,
    url: "",
  };
  try {
    const names = Object.keys(starterTextures) as StarterTexture[];
    const files = await Promise.all(
      names.map(async (name) => ({
        file: {
          path: `${name}.png`,
          data: await loadPublicFile(`textures/starter/${name}.png`),
        },
        details: { name: starterTextures[name], tags: ["starter"], source },
      })),
    );
    const { added, existing } = await importTextures(files);
    const ids = new Map(
      [...added, ...existing].map((asset) => [
        asset.fileName.replace(/\.png$/, "") as StarterTexture,
        asset.id,
      ]),
    );
    const known = new Set(
      Object.values(useAssets.getState().records)
        .filter((item) => item.type === "material")
        .filter((item) => item.source.origin === "starter")
        .map((item) => item.name),
    );
    const missing = materialPresets.filter(({ name }) => !known.has(name));
    for (const preset of missing) {
      await createMaterialAsset({
        name: preset.name,
        group: preset.group,
        description: preset.description,
        tags: ["starter"],
        source,
        style: presetStyle(preset, ids),
      });
    }
    notify(
      missing.length > 0
        ? `Added ${missing.length} starter materials`
        : "The starter materials are already in the library",
    );
  } catch (error) {
    notify(`The starter materials were not added. ${storageMessage(error)}`);
  }
}

/** Imports the models that come with the studio, through the normal import. */
export async function addStarterAssets() {
  showLibrary();
  try {
    notify(describeResult(await importStarterModels(starterAssets)));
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

const typeNames: Record<AssetRecord["type"], string> = {
  model: "model",
  texture: "texture",
  material: "material",
  hdri: "HDR image",
  lighting: "lighting",
};

const fileNote = "Your original file on the computer stays.";
const deleteNotes: Record<AssetRecord["type"], string> = {
  model: fileNote,
  texture: fileNote,
  hdri: fileNote,
  material: "Objects that already use it keep their copy.",
  lighting: "Scenes that already use it keep their lights.",
};

export async function askDeleteAsset(id: AssetId) {
  const asset = useAssets.getState().records[id];
  if (!asset) return;
  const { ask } = useUi.getState();
  const answer = await ask({
    title: `Delete ${asset.name}?`,
    text: `This deletes the ${typeNames[asset.type]} from the library in this browser. You cannot undo it. ${deleteNotes[asset.type]}`,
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
