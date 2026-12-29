import { findFile } from "./bundle";
import type { AssetBundle } from "./types";

/* Reads and checks the JSON part of GLB and GLTF files. */

export class ModelFileError extends Error {}

type GltfUri = { uri?: string; [key: string]: unknown };

export type GltfJson = {
  asset?: { version?: string; copyright?: unknown; extras?: unknown };
  buffers?: GltfUri[];
  images?: GltfUri[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  [key: string]: unknown;
};

const GLB_MAGIC = 0x46546c67;
const JSON_CHUNK = 0x4e4f534a;
const BINARY_CHUNK = 0x004e4942;

/** The loader leaves out a texture when it cannot read the image. */
const MISSING_IMAGE = "data:image/png,";

function parseJson(content: Uint8Array): GltfJson {
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(content));
    if (typeof value === "object" && value !== null) return value as GltfJson;
  } catch {
    // The error below is clearer.
  }
  throw new ModelFileError("The file is damaged. Its description is not valid.");
}

export function readModelFile(data: ArrayBuffer): {
  json: GltfJson;
  binary: Uint8Array | null;
} {
  const view = new DataView(data);
  const isGlb = data.byteLength >= 12 && view.getUint32(0, true) === GLB_MAGIC;
  if (!isGlb) return { json: parseJson(new Uint8Array(data)), binary: null };

  if (view.getUint32(4, true) !== 2) {
    throw new ModelFileError("Only version 2 of the GLB format is supported.");
  }
  if (view.getUint32(8, true) > data.byteLength) {
    throw new ModelFileError("The file is incomplete.");
  }

  let json: GltfJson | null = null;
  let binary: Uint8Array | null = null;
  let offset = 12;
  while (offset + 8 <= data.byteLength) {
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    offset += 8;
    if (offset + length > data.byteLength) {
      throw new ModelFileError("The file is incomplete.");
    }
    const chunk = new Uint8Array(data, offset, length);
    if (type === JSON_CHUNK) json ??= parseJson(chunk);
    if (type === BINARY_CHUNK) binary ??= chunk;
    offset += length;
  }
  if (!json) throw new ModelFileError("The file has no model description.");
  return { json, binary };
}

/** Puts the parts of a GLB file together. */
export function writeGlb(json: GltfJson, binary: Uint8Array | null) {
  const text = new TextEncoder().encode(JSON.stringify(json));
  const pad = (length: number) => Math.ceil(length / 4) * 4;
  const jsonLength = pad(text.length);
  const binaryLength = binary ? pad(binary.length) + 8 : 0;
  const output = new Uint8Array(12 + 8 + jsonLength + binaryLength);
  const view = new DataView(output.buffer);

  view.setUint32(0, GLB_MAGIC, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, output.length, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, JSON_CHUNK, true);
  // The format fills the JSON part with spaces.
  output.fill(0x20, 20, 20 + jsonLength);
  output.set(text, 20);
  if (binary) {
    const start = 20 + jsonLength;
    view.setUint32(start, pad(binary.length), true);
    view.setUint32(start + 4, BINARY_CHUNK, true);
    output.set(binary, start + 8);
  }
  return output;
}

/** Reads the author and license that some websites write into their models. */
export function readSource({ asset }: GltfJson) {
  const extras = (asset?.extras ?? {}) as Record<string, unknown>;
  const clean = (value: unknown) =>
    typeof value === "string" ? value.trim().slice(0, 500) : "";
  return {
    author: clean(extras.author) || clean(asset?.copyright),
    license: clean(extras.license),
    url: clean(extras.source),
  };
}

const supportedExtensions =
  /^(KHR_(materials_\w+|texture_transform|mesh_quantization|lights_punctual|draco_mesh_compression)|EXT_(meshopt_compression|texture_webp|texture_avif|mesh_gpu_instancing))$/;

function checkFormat({ asset, extensionsRequired = [] }: GltfJson) {
  if (!asset?.version?.startsWith("2")) {
    throw new ModelFileError("Only GLTF 2.0 models are supported.");
  }
  const missing = extensionsRequired.filter(
    (name) => !supportedExtensions.test(name),
  );
  if (missing.length > 0) {
    throw new ModelFileError(
      `The model needs features that are not supported: ${missing.join(", ")}.`,
    );
  }
}

const imageTypes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
};

export type PreparedModel = {
  /** The content for the loader. It only points to local data. */
  content: ArrayBuffer | string;
  json: GltfJson;
  /** The original files that the model really uses. */
  usedPaths: Set<string>;
  missingFiles: string[];
  /** Frees the temporary addresses. */
  release: () => void;
};

/**
 * Connects a model with its files. Every address in the model is replaced by a
 * local one, so the loader can never request anything from the internet. The
 * original files are not changed.
 */
export async function prepareModel(
  bundle: AssetBundle,
): Promise<PreparedModel> {
  const main = bundle.files.find((file) => file.path === bundle.main);
  if (!main) throw new ModelFileError("The model file is missing.");

  const original = readModelFile(await main.data.arrayBuffer());
  checkFormat(original.json);

  const json = structuredClone(original.json);
  const usedPaths = new Set([bundle.main]);
  const missingFiles: string[] = [];
  const missingBuffers: string[] = [];
  const urls: string[] = [];

  function localAddress(uri: string): string | null {
    if (/^data:/i.test(uri)) return uri;
    // Addresses such as https: or //server are never loaded.
    if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(uri)) return null;
    const file = findFile(bundle, uri);
    if (!file) return null;
    usedPaths.add(file.path);
    const type = imageTypes[file.path.split(".").at(-1)?.toLowerCase() ?? ""];
    const url = URL.createObjectURL(
      type ? new Blob([file.data], { type }) : file.data,
    );
    urls.push(url);
    return url;
  }

  for (const buffer of json.buffers ?? []) {
    if (buffer.uri === undefined) continue;
    const address = localAddress(buffer.uri);
    if (address === null) missingBuffers.push(buffer.uri);
    else buffer.uri = address;
  }
  for (const image of json.images ?? []) {
    if (image.uri === undefined) continue;
    const address = localAddress(image.uri);
    if (address === null) missingFiles.push(image.uri);
    image.uri = address ?? MISSING_IMAGE;
  }

  const release = () => urls.forEach((url) => URL.revokeObjectURL(url));
  if (missingBuffers.length > 0) {
    release();
    throw new ModelFileError(
      `The model needs ${missingBuffers.join(", ")}. Choose this file together with the GLTF file.`,
    );
  }

  return {
    content: original.binary
      ? writeGlb(json, original.binary).buffer
      : JSON.stringify(json),
    json,
    usedPaths,
    missingFiles,
    release,
  };
}
