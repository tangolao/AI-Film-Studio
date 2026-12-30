import {
  addPackedAssets,
  loadThumbnail,
  type PackedAsset,
} from "../assets/library";
import { hasFile } from "../assets/types";
import { loadCheckedFile } from "../assets/modelCache";
import { replaceAssetIds } from "../assets/references";
import { storageMessage } from "../storage/database";
import { useProject } from "../store/useProjectStore";
import { useUi } from "../store/useUiStore";
import { chooseFiles } from "../utils/chooseFiles";
import { safeFileName } from "../utils/fileName";
import { readLiveProject } from "./liveProject";
import {
  PACKAGE_ENDING,
  PackageError,
  packageLimits,
  readPackage,
  writePackage,
} from "./package";
import { importProject, openImportedProject } from "./session";
import type { Project } from "./types";

const MAX_JSON_SIZE = 100 * 1024 * 1024;

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Give the browser time to start the download.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  useUi.getState().notify(`Exported ${fileName}`);
}

function projectToExport(): Project {
  return { ...readLiveProject(), modifiedAt: new Date().toISOString() };
}

/** Downloads the open project as a JSON file, which has no model files. */
export async function exportProject() {
  const project = projectToExport();
  const count = project.assets.length;
  if (count > 0) {
    const answer = await useUi.getState().ask({
      title: "JSON does not contain models and textures",
      text: `This project uses ${count} imported ${count === 1 ? "file" : "files"}. A JSON file only describes them, so they are missing on another computer. A project package contains the files.`,
      actions: [
        { id: "json", label: "Export JSON anyway" },
        { id: "package", label: "Export package", isPrimary: true },
      ],
    });
    if (!answer) return;
    if (answer.action === "package") return exportPackage();
  }
  download(
    new Blob([JSON.stringify(project, null, 2)], { type: "application/json" }),
    `${safeFileName(project.name)}.json`,
  );
}

/** Downloads the open project together with its model files. */
export async function exportPackage() {
  const { ask, notify } = useUi.getState();
  const project = projectToExport();
  notify("Making the project package");
  try {
    const assets: PackedAsset[] = [];
    for (const asset of project.assets.filter(hasFile)) {
      assets.push({
        asset,
        bundle: await loadCheckedFile(asset.fileHash).catch(() => null),
        thumbnail: asset.hasThumbnail
          ? await loadThumbnail(asset.id).catch(() => null)
          : null,
      });
    }
    const missing = assets.filter(({ bundle }) => !bundle);
    if (missing.length > 0) {
      const names = missing.map(({ asset }) => asset.name).join(", ");
      const answer = await ask({
        title: "Some files are missing",
        text: `The package cannot contain ${names}. Find the files in the asset library first to make a complete package.`,
        actions: [{ id: "export", label: "Export without them" }],
      });
      if (!answer) return;
    }
    const data = await writePackage(project, assets);
    download(
      new Blob([data], { type: "application/zip" }),
      `${safeFileName(project.name)}${PACKAGE_ENDING}`,
    );
  } catch (error) {
    notify(`The package was not made. ${storageMessage(error)}`);
  }
}

/** Lets the user choose a project package or a JSON file. */
export async function chooseProjectFile() {
  const [file] = await chooseFiles(`${PACKAGE_ENDING},.json,application/json`);
  if (file) await readProjectFile(file);
}

export function isProjectFile(name: string) {
  return /\.(aifilm|json)$/i.test(name);
}

async function refuse(problem: unknown) {
  await useUi.getState().ask({
    title: "This package cannot be imported",
    text: `${storageMessage(problem)} Your open project was not changed.`,
    actions: [],
    cancelLabel: "Close",
  });
}

async function importPackage(file: File): Promise<boolean> {
  if (file.size > packageLimits.file) {
    await refuse(new PackageError("It is larger than 1 GB."));
    return false;
  }
  useUi.getState().notify(`Reading ${file.name}`);
  try {
    const content = await readPackage(new Uint8Array(await file.arrayBuffer()));
    return await openImportedProject(
      content.project,
      async (project) => {
        const newIds = await addPackedAssets(content.assets);
        return replaceAssetIds(project, newIds);
      },
      content.warnings,
    );
  } catch (error) {
    await refuse(error);
    return false;
  }
}

export async function readProjectFile(file: File) {
  const { notify, setProjectDialog } = useUi.getState();
  try {
    if (file.name.toLowerCase().endsWith(PACKAGE_ENDING)) {
      if (await importPackage(file)) setProjectDialog(null);
      return;
    }
    if (file.size > MAX_JSON_SIZE) {
      notify("The file is larger than 100 MB, so it is not a project file.");
      return;
    }
    if (await importProject(await file.text())) setProjectDialog(null);
  } catch {
    notify(`${file.name} could not be read.`);
  }
}

/** Asks for a name. Returns null when the user cancels. */
async function askName(title: string, value: string, label: string) {
  const answer = await useUi.getState().ask({
    title,
    text: "",
    input: { label: "Project name", value },
    actions: [{ id: "save", label, isPrimary: true }],
  });
  return answer ? answer.text.trim() : null;
}

export function askRename(id = useProject.getState().id) {
  const { projects, name: openName, id: openId } = useProject.getState();
  const current =
    id === openId ? openName : projects.find((item) => item.id === id)?.name;
  return askName("Rename project", current ?? "", "Rename");
}

export function askSaveAs() {
  const { name } = useProject.getState();
  return askName("Save project as", `${name} copy`, "Save as new project");
}

export async function askDelete(name: string) {
  const answer = await useUi.getState().ask({
    title: `Delete ${name}?`,
    text: "This deletes the project and its backups from this browser. You cannot undo it.",
    actions: [{ id: "delete", label: "Delete project", isDanger: true }],
  });
  return answer?.action === "delete";
}
