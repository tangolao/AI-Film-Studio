import { createId } from "../scene/factory";
import { result, runTransaction } from "../storage/database";
import {
  ConflictError,
  planBackup,
  projectInfo,
  type Backup,
  type ProjectStorage,
  type StoredProject,
} from "./storage";
import type { ProjectInfo } from "./types";

type BackupRecord = Backup & { key?: number };

function backupsOf(transaction: IDBTransaction, id: string) {
  const index = transaction.objectStore("backups").index("projectId");
  return result<BackupRecord[]>(index.getAll(id));
}

export function createIndexedDbStorage(): ProjectStorage {
  return {
    list: () =>
      runTransaction(["projectInfo"], "readonly", (transaction) =>
        result<ProjectInfo[]>(transaction.objectStore("projectInfo").getAll()),
      ),

    load: (id) =>
      runTransaction(["projects"], "readonly", async (transaction) => {
        const stored = await result<(StoredProject & { id: string }) | undefined>(
          transaction.objectStore("projects").get(id),
        );
        return stored ? { saveId: stored.saveId, data: stored.data } : null;
      }),

    save: (project, expectedSaveId) =>
      runTransaction(
        ["projects", "projectInfo", "backups"],
        "readwrite",
        async (transaction) => {
          const projects = transaction.objectStore("projects");
          const backups = transaction.objectStore("backups");
          const { id } = project;

          const stored = await result<StoredProject | undefined>(
            projects.get(id),
          );
          if ((stored?.saveId ?? null) !== expectedSaveId) {
            throw new ConflictError();
          }

          if (stored) {
            const now = Date.now();
            const plan = planBackup(await backupsOf(transaction, id), now);
            if (plan.shouldAdd) {
              const backup: Backup = {
                projectId: id,
                savedAt: now,
                reason: "regular",
                data: stored.data,
              };
              backups.add(backup);
            }
            for (const { key } of plan.remove) {
              if (key !== undefined) backups.delete(key);
            }
          }

          const saveId = createId();
          projects.put({ id, saveId, data: project });
          transaction.objectStore("projectInfo").put(projectInfo(project));
          return saveId;
        },
      ),

    remove: (id) =>
      runTransaction(
        ["projects", "projectInfo", "backups"],
        "readwrite",
        async (transaction) => {
          transaction.objectStore("projects").delete(id);
          transaction.objectStore("projectInfo").delete(id);
          const backups = transaction.objectStore("backups");
          for (const { key } of await backupsOf(transaction, id)) {
            if (key !== undefined) backups.delete(key);
          }
        },
      ),

    backups: (id) =>
      runTransaction(["backups"], "readonly", async (transaction) =>
        (await backupsOf(transaction, id)).sort(
          (a, b) => b.savedAt - a.savedAt,
        ),
      ),

    keepDamaged: (id) =>
      runTransaction(["projects", "backups"], "readwrite", async (transaction) => {
        const stored = await result<StoredProject | undefined>(
          transaction.objectStore("projects").get(id),
        );
        if (!stored) return;
        const backup: Backup = {
          projectId: id,
          savedAt: Date.now(),
          reason: "damaged",
          data: stored.data,
        };
        transaction.objectStore("backups").add(backup);
      }),
  };
}
