import { refreshLibrary } from "../assets/library";
import { hasFile } from "../assets/types";
import { createId } from "../scene/factory";
import { hasSceneChanged } from "../scene/snapshot";
import { storageMessage } from "../storage/database";
import { useAssets } from "../store/useAssetStore";
import { useHistory } from "../store/useHistoryStore";
import { usePreferences } from "../store/usePreferencesStore";
import { useProject } from "../store/useProjectStore";
import { useScene } from "../store/useSceneStore";
import { useTimeline } from "../store/useTimelineStore";
import { useUi } from "../store/useUiStore";
import { createAutosave } from "./autosave";
import { readLiveProject, showProject } from "./liveProject";
import { parseProject, parseProjectText } from "./schema";
import { ConflictError, type ProjectStorage } from "./storage";
import {
  createFromTemplate,
  createProject,
  templates,
  type TemplateId,
} from "./templates";
import type { Project } from "./types";

/*
 * The open project and its life: open, change, save, and switch. Components and
 * commands call these functions. Only this file talks to the storage.
 */

let storage: ProjectStorage;
/** The save ID of the stored version that this session continues from. */
let saveId: string | null = null;
/** Counts changes, so a change during a save is not marked as saved. */
let revision = 0;
let savedRevision = 0;
/** The user chose to decide later about a conflict with another tab. */
let isConflictPostponed = false;
/** True while a project is shown, because that also changes the stores. */
let isSwitching = false;

function notify(text: string) {
  useUi.getState().notify(text);
}

export function hasUnsavedChanges() {
  return revision !== savedRevision;
}

/** Updates the list for the project browser. */
export async function refreshProjects() {
  const projects = await storage.list();
  projects.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  useProject.setState({ projects });
}

async function writeProject() {
  const target = revision;
  const project = { ...readLiveProject(), modifiedAt: new Date().toISOString() };
  // The last problem stays visible until a save works.
  useProject.setState({ status: "saving" });

  try {
    // Never replace a good stored version with data that cannot be opened.
    const check = parseProject(project);
    if (!check.ok) throw new Error(check.message);

    saveId = await storage.save(project, saveId);
    savedRevision = target;
    useProject.setState({
      modifiedAt: project.modifiedAt,
      problem: null,
      status: hasUnsavedChanges() ? "unsaved" : "saved",
    });
    usePreferences.getState().setLastProjectId(project.id);
  } catch (error) {
    useProject.setState({ status: "failed", problem: storageMessage(error) });
    if (error instanceof ConflictError && !isConflictPostponed) {
      void resolveConflict();
    }
    throw error;
  }
  // The project is safe. A problem with the list must not look like a failure.
  await refreshProjects().catch(() => {});
}

const autosave = createAutosave({ save: writeProject });

function markChanged() {
  if (isSwitching) return;
  revision += 1;
  if (useProject.getState().status !== "saving") {
    useProject.setState({ status: "unsaved" });
  }
  // A drag saves once, when it ends.
  if (!useHistory.getState().gesture) autosave.changed();
}

let stopWatching: (() => void)[] = [];

/** Starts to watch everything that belongs in a project file. */
function watchChanges() {
  stopWatching.forEach((stop) => stop());

  const stopScene = useScene.subscribe((state, previous) => {
    if (hasSceneChanged(state, previous)) markChanged();
  });
  const stopTimeline = useTimeline.subscribe(markChanged);
  const stopHistory = useHistory.subscribe((state, previous) => {
    if (previous.gesture && !state.gesture && hasUnsavedChanges()) {
      autosave.changed();
    }
  });
  stopWatching = [stopScene, stopTimeline, stopHistory];
}

/** Another tab saved this project. Let the user decide what happens. */
let isResolvingConflict = false;
async function resolveConflict() {
  if (isResolvingConflict) return;
  isResolvingConflict = true;
  try {
    const { id, name } = useProject.getState();
    const answer = await useUi.getState().ask({
      title: `${name} changed in another tab`,
      text: "Your version was not saved, so nothing is lost. Save it as a copy, or open the version from the other tab and drop your latest changes.",
      actions: [
        { id: "copy", label: "Save as a copy", isPrimary: true },
        { id: "open", label: "Open the other version" },
      ],
      cancelLabel: "Decide later",
    });
    if (!answer) isConflictPostponed = true;
    if (answer?.action === "copy") await saveProjectAs(`${name} copy`);
    if (answer?.action === "open") {
      await autosave.cancel();
      if (!(await openStored(id))) notify(`${name} no longer exists.`);
    }
  } finally {
    isResolvingConflict = false;
  }
}

/** Shows a project. The next save continues from the given version. */
function activate(project: Project, storedSaveId: string | null) {
  isSwitching = true;
  showProject(project);
  isSwitching = false;
  saveId = storedSaveId;
  savedRevision = revision;
  isConflictPostponed = false;
  useProject.setState({ status: "saved", problem: null });
  if (storedSaveId) usePreferences.getState().setLastProjectId(project.id);
  // Find out which model files of this project are missing.
  if (project.assets.length > 0) void refreshLibrary().catch(() => {});
}

/** Shows a project that is not stored yet and saves it. */
async function activateNew(project: Project) {
  activate(project, null);
  revision += 1;
  useProject.setState({ status: "unsaved" });
  autosave.changed();
  // A failure is already visible in the save status.
  await autosave.flush().catch(() => {});
}

/** Saves the open project before another one replaces it. */
async function canLeaveProject() {
  if (!hasUnsavedChanges()) {
    await autosave.cancel();
    return true;
  }
  try {
    await autosave.flush();
    await autosave.cancel();
    return true;
  } catch {
    const { name, problem } = useProject.getState();
    const answer = await useUi.getState().ask({
      title: `${name} cannot be saved`,
      text: `${problem ?? ""} If you continue, your latest changes are lost. Export the project first to keep them.`,
      actions: [{ id: "leave", label: "Continue without saving", isDanger: true }],
    });
    if (answer?.action !== "leave") return false;
    await autosave.cancel();
    return true;
  }
}

/**
 * Opens a stored project. Damaged data is replaced by the last good backup, but
 * the damaged data is kept. Returns false when nothing can be opened.
 */
async function openStored(id: string): Promise<boolean> {
  const stored = await storage.load(id);
  if (!stored) return false;

  const result = parseProject(stored.data);
  if (result.ok) {
    if (result.warnings.length > 0) {
      // Keep the data as it was, because the next save replaces it.
      await storage.keepDamaged(id);
      notify(`Some settings were damaged and replaced. ${result.warnings[0]}`);
    }
    activate(result.project, stored.saveId);
    return true;
  }
  if (result.reason === "unsupported") {
    notify(result.message);
    return false;
  }

  for (const backup of await storage.backups(id)) {
    const recovered = parseProject(backup.data);
    if (backup.reason !== "regular" || !recovered.ok) continue;

    const { project } = recovered;
    const time = new Date(backup.savedAt).toLocaleString();
    await storage.keepDamaged(id);
    activate(project, stored.saveId);
    notify(`${project.name} was damaged. The version from ${time} is open.`);
    return true;
  }
  notify("This project is damaged and has no backup. Its data was kept.");
  return false;
}

/** Opens the last project, or the River Run demo on the first visit. */
export async function startSession(projectStorage: ProjectStorage) {
  storage = projectStorage;
  watchChanges();

  try {
    await refreshProjects();
    const { lastProjectId } = usePreferences.getState();
    const others = useProject.getState().projects.map((item) => item.id);
    const candidates = new Set(
      lastProjectId ? [lastProjectId, ...others] : others,
    );
    for (const id of candidates) {
      if (await openStored(id).catch(() => false)) return;
    }
  } catch (error) {
    // Work without storage. The user can still export the project.
    activate(createProject("river", templates.river.label), null);
    revision += 1;
    useProject.setState({ status: "failed", problem: storageMessage(error) });
    return;
  }
  await activateNew(createProject("river", templates.river.label));
}

export async function saveProject() {
  // Save even without changes, so the camera position is stored too.
  if (!hasUnsavedChanges()) revision += 1;
  isConflictPostponed = false;
  autosave.changed();
  await autosave.flush().catch(() => {});
}

/** Saves quickly when the page is hidden or closed. */
export function flushChanges() {
  if (hasUnsavedChanges()) void autosave.flush().catch(() => {});
}

export async function newProject(template: TemplateId, name: string) {
  if (!(await canLeaveProject())) return;
  let project: Project;
  try {
    if (template !== "empty" && template !== "river") {
      notify(`Preparing ${templates[template].label}`);
    }
    project = await createFromTemplate(template, name);
  } catch (error) {
    notify(`The project was not created. ${storageMessage(error)}`);
    return;
  }
  await activateNew(project);
  notify(`Created ${name}`);
}

export async function openProject(id: string) {
  if (id === useProject.getState().id) return;
  if (!(await canLeaveProject())) return;
  try {
    if (await openStored(id)) return;
  } catch (error) {
    notify(`The project could not be opened. ${storageMessage(error)}`);
  }
  await refreshProjects().catch(() => {});
}

/** Continues in a copy. The original keeps its last saved version. */
export async function saveProjectAs(name: string) {
  await autosave.cancel();
  const now = new Date().toISOString();
  useProject.setState({ id: createId(), name, createdAt: now });
  saveId = null;
  await saveProject();
}

/** Reads any project, also when it is not the open one. */
async function readStored(id: string) {
  const stored = await storage.load(id);
  if (!stored) throw new Error("The project no longer exists.");
  const result = parseProject(stored.data);
  if (!result.ok) throw new Error(result.message);
  return { project: result.project, saveId: stored.saveId };
}

export async function renameProject(id: string, name: string) {
  if (id === useProject.getState().id) {
    useProject.setState({ name });
    await saveProject();
    return;
  }
  try {
    const stored = await readStored(id);
    await storage.save({ ...stored.project, name }, stored.saveId);
    await refreshProjects();
  } catch (error) {
    notify(`The project was not renamed. ${storageMessage(error)}`);
  }
}

export async function duplicateProject(id: string) {
  try {
    // Include the latest changes when the project is open.
    if (id === useProject.getState().id) await autosave.flush();
    const { project } = await readStored(id);
    const now = new Date().toISOString();
    await storage.save(
      {
        ...project,
        id: createId(),
        name: `${project.name} copy`,
        createdAt: now,
        modifiedAt: now,
      },
      null,
    );
    await refreshProjects();
  } catch (error) {
    notify(`The project was not duplicated. ${storageMessage(error)}`);
  }
}

/** Deletes a project and its backups. Ask the user before calling this. */
export async function deleteProject(id: string) {
  const isOpen = id === useProject.getState().id;
  try {
    if (isOpen) await autosave.cancel();
    await storage.remove(id);
    await refreshProjects();
  } catch (error) {
    notify(`The project was not deleted. ${storageMessage(error)}`);
    if (isOpen && hasUnsavedChanges()) autosave.changed();
    return;
  }

  if (!isOpen) return;
  for (const { id: nextId } of useProject.getState().projects) {
    if (await openStored(nextId).catch(() => false)) return;
  }
  await activateNew(createProject("river", templates.river.label));
}

/** Opens a project from the text of a file. Returns false when it is refused. */
export async function importProject(content: string): Promise<boolean> {
  const result = parseProjectText(content);
  if (!result.ok) {
    await useUi.getState().ask({
      title:
        result.reason === "unsupported"
          ? "This project is too new"
          : "This file cannot be imported",
      text: `${result.message} Your open project was not changed.`,
      actions: [],
      cancelLabel: "Close",
    });
    return false;
  }

  return openImportedProject(result.project, undefined, result.warnings);
}

/**
 * Opens a project that came from outside. `prepare` runs after the user agreed
 * to leave the open project, and can change the new one.
 */
export async function openImportedProject(
  imported: Project,
  prepare: (project: Project) => Promise<Project> = async (project) => project,
  /** Problems of the file. The user has to know what is not the same. */
  warnings: string[] = [],
): Promise<boolean> {
  if (!(await canLeaveProject())) return false;
  let project = await prepare(imported);
  // Do not replace a stored project that has the same ID.
  const existing = await storage.load(project.id).catch(() => null);
  if (existing) project = { ...project, id: createId() };

  await activateNew(project);
  const missing = missingAssets(project);
  if (missing > 0) {
    notify(
      `Imported ${project.name}. ${missing} of its files ${missing === 1 ? "is" : "are"} not in this browser.`,
    );
  } else {
    notify(
      existing
        ? `Imported ${project.name} as a copy, because you already have it.`
        : `Imported ${project.name}`,
    );
  }
  if (warnings.length > 0) await showImportWarnings(warnings);
  return true;
}

const MAX_WARNINGS = 5;

/** The file itself is unchanged, so the user can still go back to it. */
async function showImportWarnings(warnings: string[]) {
  const more = warnings.length - MAX_WARNINGS;
  await useUi.getState().ask({
    title: "Parts of this project were damaged",
    text: `The studio left these parts out or replaced them: ${warnings.slice(0, MAX_WARNINGS).join(" ")}${more > 0 ? ` There are ${more} more.` : ""} Your file was not changed, so keep it.`,
    actions: [],
    cancelLabel: "Close",
  });
}

/** Counts the models and textures that have no files in the library. */
function missingAssets({ assets }: Project) {
  const { records } = useAssets.getState();
  const hashes = new Set(
    Object.values(records)
      .filter(hasFile)
      .map((item) => item.fileHash),
  );
  return assets.filter(
    (asset) => hasFile(asset) && !hashes.has(asset.fileHash),
  ).length;
}
