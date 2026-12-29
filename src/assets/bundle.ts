import { createId } from "../scene/factory";
import type { AssetBundle } from "./types";

/* Works with the files of an asset before they are loaded as a model. */

function toHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function hashBytes(data: ArrayBuffer): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", data));
}

/** Browsers only offer hashes on HTTPS pages and on localhost. */
export function canHash() {
  return typeof crypto.subtle !== "undefined";
}

/**
 * Identifies files by their content. One GLB file has the same hash under any
 * file name. For a GLTF file the paths matter, because it points to them.
 */
export async function hashBundle({ files }: AssetBundle): Promise<string> {
  if (!canHash()) return createId();
  const hashes = await Promise.all(
    files.map(async ({ path, data }) => ({
      path,
      hash: await hashBytes(await data.arrayBuffer()),
    })),
  );
  if (hashes.length === 1) return hashes[0].hash;

  const lines = hashes
    .sort((a, b) => (a.path < b.path ? -1 : 1))
    .map(({ path, hash }) => `${path}\n${hash}`);
  const summary = new TextEncoder().encode(lines.join("\n"));
  return hashBytes(summary.buffer);
}

export function bundleSize({ files }: AssetBundle) {
  return files.reduce((total, { data }) => total + data.size, 0);
}

/** A file with its path inside a dropped folder. */
export type ImportFile = { path: string; data: Blob };

export const isImagePath = (path: string) => /\.(png|jpe?g|webp)$/i.test(path);

export const isHdriPath = (path: string) => /\.(hdr|exr)$/i.test(path);

const isModel = (path: string) => /\.(glb|gltf)$/i.test(path);

/**
 * Makes one bundle for each model. A GLB file has everything inside. A GLTF file
 * gets the other files, and the loader later keeps only the ones it needs.
 */
export function groupFiles(files: ImportFile[]): AssetBundle[] {
  const others = files.filter(({ path }) => !isModel(path));
  return files
    .filter(({ path }) => isModel(path))
    .map((file) => ({
      main: file.path,
      files: /\.gltf$/i.test(file.path) ? [file, ...others] : [file],
    }));
}

function folderOf(path: string) {
  return path.includes("/") ? path.slice(0, path.lastIndexOf("/") + 1) : "";
}

/** Resolves "." and "..". Returns null when a path leaves the top folder. */
function normalizePath(path: string): string | null {
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join("/");
}

/** Finds a file that a GLTF file points to. */
export function findFile(bundle: AssetBundle, uri: string) {
  let decoded = uri;
  try {
    decoded = decodeURIComponent(uri);
  } catch {
    // Keep names with a plain percent sign.
  }
  const wanted = decoded.replaceAll("\\", "/");
  const path = normalizePath(folderOf(bundle.main) + wanted);
  const exact = bundle.files.find(
    (file) => path !== null && normalizePath(file.path) === path,
  );
  if (exact) return exact;

  // Files that were chosen one by one have no folders, so compare the names.
  const name = wanted.split("/").at(-1)?.toLowerCase();
  const matches = bundle.files.filter(
    (file) => file.path.split("/").at(-1)?.toLowerCase() === name,
  );
  return matches.length === 1 ? matches[0] : undefined;
}
