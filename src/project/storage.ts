import type { Project, ProjectInfo } from "./types";

/** A project as it is in storage. The data is unknown until it is checked. */
export type StoredProject = {
  /** Changes with every save. It shows if another tab saved in between. */
  saveId: string;
  data: unknown;
};

export type Backup = {
  projectId: string;
  /** In milliseconds. */
  savedAt: number;
  /** Damaged data is kept for manual recovery and is never removed. */
  reason: "regular" | "damaged";
  data: unknown;
};

/**
 * Where projects are kept. The session only knows this interface, so tests use
 * memory and a cloud service could be added later.
 */
export type ProjectStorage = {
  list: () => Promise<ProjectInfo[]>;
  load: (id: string) => Promise<StoredProject | null>;
  /**
   * Saves all data or nothing. Throws ConflictError when the stored project is
   * not the one this session last read. Use null for a new project.
   */
  save: (project: Project, expectedSaveId: string | null) => Promise<string>;
  remove: (id: string) => Promise<void>;
  /** Newest first. */
  backups: (id: string) => Promise<Backup[]>;
  /** Copies damaged data to a safe place before anything replaces it. */
  keepDamaged: (id: string) => Promise<void>;
};

export class ConflictError extends Error {
  constructor() {
    super("The project was changed or deleted in another tab.");
    this.name = "ConflictError";
  }
}

export function projectInfo(project: Project): ProjectInfo {
  const { id, name, createdAt, modifiedAt, scene } = project;
  return {
    id,
    name,
    createdAt,
    modifiedAt,
    objectCount: Object.keys(scene.objects).length,
  };
}

const BACKUP_INTERVAL = 5 * 60 * 1000;
const MAX_BACKUPS = 5;

/** Decides if a save keeps the old version and which old backups can go. */
export function planBackup<T extends Pick<Backup, "savedAt" | "reason">>(
  existing: T[],
  now: number,
): { shouldAdd: boolean; remove: T[] } {
  const regular = existing
    .filter((backup) => backup.reason === "regular")
    .sort((a, b) => b.savedAt - a.savedAt);
  const newest = regular[0];
  const shouldAdd = !newest || now - newest.savedAt >= BACKUP_INTERVAL;
  return {
    shouldAdd,
    remove: regular.slice(shouldAdd ? MAX_BACKUPS - 1 : MAX_BACKUPS),
  };
}
