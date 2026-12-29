import type { ImportFile } from "../assets/bundle";

/** The drag data of an asset from the library. It holds the asset ID. */
export const ASSET_DRAG_TYPE = "application/x-ai-film-studio-asset";

const MAX_FILES = 2000;

function readFile(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

async function readFolder(
  folder: FileSystemDirectoryEntry,
): Promise<FileSystemEntry[]> {
  const reader = folder.createReader();
  const entries: FileSystemEntry[] = [];
  // The browser gives the content in parts. An empty part is the end.
  for (;;) {
    const part = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject),
    );
    if (part.length === 0) return entries;
    entries.push(...part);
  }
}

/** Reads dropped files and folders. Folders keep the paths for GLTF files. */
export async function readDroppedFiles(
  data: DataTransfer,
): Promise<ImportFile[]> {
  // The browser clears this list after the event, so read it first.
  const queue = [...data.items].flatMap(
    (item) => item.webkitGetAsEntry?.() ?? [],
  );
  if (queue.length === 0) return toImportFiles([...data.files]);

  const files: ImportFile[] = [];
  while (queue.length > 0 && files.length < MAX_FILES) {
    const entry = queue.shift() as FileSystemEntry;
    if (entry.isDirectory) {
      queue.push(...(await readFolder(entry as FileSystemDirectoryEntry)));
    } else {
      const file = await readFile(entry as FileSystemFileEntry);
      files.push({ path: entry.fullPath.replace(/^\/+/, ""), data: file });
    }
  }
  return files;
}

export function toImportFiles(files: File[]): ImportFile[] {
  return files.map((file) => ({ path: file.name, data: file }));
}
