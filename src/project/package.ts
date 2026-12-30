import {
  strFromU8,
  strToU8,
  unzip,
  zip,
  type AsyncZippable,
  type Unzipped,
} from "three/examples/jsm/libs/fflate.module.js";
import { hashBundle } from "../assets/bundle";
import { readModelFile } from "../assets/gltfFile";
import { readImageHeader } from "../assets/imageFile";
import type { PackedAsset } from "../assets/library";
import { isHash } from "../assets/schema";
import { hasFile, type AssetBundle, type FileAsset } from "../assets/types";
import { readHdriHeader } from "../lighting/hdri";
import {
  date,
  flag,
  id,
  list,
  number,
  record,
  SchemaError,
  text,
} from "./checks";
import { parseProjectText } from "./schema";
import type { Project } from "./types";

/*
 * A project package is a ZIP file with the ending .aifilm:
 *
 * - manifest.json: the version and a list of all files
 * - project.json: the same data as the JSON export
 * - assets/<hash>/<number>.<ending>: the model files, each set only once
 * - thumbnails/<asset ID>.webp
 *
 * Original file names are only in the manifest. They are never used as paths in
 * the archive.
 */

export const PACKAGE_FORMAT = "ai-film-studio-package";
export const PACKAGE_VERSION = 1;
export const PACKAGE_ENDING = ".aifilm";

const MB = 1024 * 1024;
export const packageLimits = {
  /** The size of the package file. */
  file: 1024 * MB,
  /** One file inside, after it is unpacked. */
  entry: 512 * MB,
  /** All files inside, after they are unpacked. */
  total: 1536 * MB,
  entries: 5000,
  /** Real files never shrink this much. */
  ratio: 200,
};

export class PackageError extends Error {}

type PackedFile = { entry: string; path: string; size: number };

type Manifest = {
  format: typeof PACKAGE_FORMAT;
  packageVersion: number;
  createdAt: string;
  project: "project.json";
  assets: {
    id: string;
    name: string;
    fileHash: string;
    /** The file was not available when the package was made. */
    missing: boolean;
    main: string;
    files: PackedFile[];
    thumbnail: string | null;
  }[];
};

/* Writing */

async function bytesOf(data: Blob) {
  return new Uint8Array(await data.arrayBuffer());
}

function endingOf(path: string) {
  const ending = path.split(".").at(-1)?.toLowerCase() ?? "";
  return /^[a-z0-9]{1,5}$/.test(ending) ? ending : "bin";
}

// These formats are already compressed.
const isCompressed = (path: string) => /\.(png|jpe?g|webp|avif)$/i.test(path);

function zipAsync(files: AsyncZippable): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    zip(files, { level: 6 }, (error, data) => {
      if (error) reject(new PackageError(error.message));
      else resolve(data as Uint8Array<ArrayBuffer>);
    });
  });
}

export async function writePackage(
  project: Project,
  assets: PackedAsset[],
): Promise<Uint8Array<ArrayBuffer>> {
  const files: AsyncZippable = {};
  const manifest: Manifest = {
    format: PACKAGE_FORMAT,
    packageVersion: PACKAGE_VERSION,
    createdAt: new Date().toISOString(),
    project: "project.json",
    assets: [],
  };

  for (const { asset, bundle, thumbnail } of assets) {
    const packed: PackedFile[] = [];
    for (const [index, { path, data }] of (bundle?.files ?? []).entries()) {
      const entry = `assets/${asset.fileHash}/${index}.${endingOf(path)}`;
      packed.push({ entry, path, size: data.size });
      // Two assets can share the same files.
      files[entry] ??= [
        await bytesOf(data),
        { level: isCompressed(path) ? 0 : 6 },
      ];
    }
    const image = thumbnail ? `thumbnails/${asset.id}.webp` : null;
    if (thumbnail && image) files[image] = [await bytesOf(thumbnail), { level: 0 }];
    manifest.assets.push({
      id: asset.id,
      name: asset.name,
      fileHash: asset.fileHash,
      missing: bundle === null,
      main: bundle?.main ?? "",
      files: packed,
      thumbnail: image,
    });
  }

  files["project.json"] = strToU8(JSON.stringify(project, null, 2));
  return zipAsync({
    "manifest.json": strToU8(JSON.stringify(manifest, null, 2)),
    ...files,
  });
}

/* Reading */

/** True for a relative path that stays inside its folder. */
export function isSafePath(path: string) {
  if (path === "" || path.length > 500) return false;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f]|^\/|^[a-z]:/i.test(path)) return false;
  return !path.split("/").includes("..");
}

/** Unpacks the archive. All sizes are checked before anything is unpacked. */
function unzipSafely(data: Uint8Array): Promise<Unzipped> {
  let entries = 0;
  let total = 0;
  const names = new Set<string>();
  let problem: PackageError | null = null;

  return new Promise((resolve, reject) => {
    unzip(
      data,
      {
        filter: ({ name, size, originalSize }) => {
          entries += 1;
          total += originalSize;
          if (problem) return false;
          if (!isSafePath(name)) {
            problem = new PackageError("It contains an unsafe file path.");
          } else if (names.has(name)) {
            problem = new PackageError("It contains the same file twice.");
          } else if (entries > packageLimits.entries) {
            problem = new PackageError("It contains too many files.");
          } else if (
            originalSize > packageLimits.entry ||
            total > packageLimits.total
          ) {
            problem = new PackageError("Its content is too large.");
          } else if (
            originalSize > MB &&
            originalSize > size * packageLimits.ratio
          ) {
            problem = new PackageError("Its content is compressed too much.");
          }
          names.add(name);
          // Folders have no content.
          return !problem && !name.endsWith("/");
        },
      },
      (error, files) => {
        if (problem) reject(problem);
        else if (error) {
          reject(new PackageError("It is damaged or not a package."));
        } else resolve(files);
      },
    );
  });
}

function readManifest(content: Uint8Array | undefined): Manifest {
  if (!content) throw new PackageError("Its list of files is missing.");
  let value: unknown;
  try {
    value = JSON.parse(strFromU8(content));
  } catch {
    throw new PackageError("Its list of files is damaged.");
  }
  const data = record(value, "manifest");
  if (data.format !== PACKAGE_FORMAT) {
    throw new PackageError("It is not an AI Film Studio package.");
  }
  const version = number(data.packageVersion, "packageVersion", 1);
  if (version > PACKAGE_VERSION) {
    throw new PackageError("It was made with a newer version of the studio.");
  }
  return {
    format: PACKAGE_FORMAT,
    packageVersion: version,
    createdAt: date(data.createdAt, "createdAt"),
    project: "project.json",
    assets: list(data.assets, "assets", (item, path) => {
      const asset = record(item, path);
      const missing = flag(asset.missing, `${path}.missing`);
      if (!isHash(asset.fileHash)) {
        throw new SchemaError(`${path}.fileHash is not valid.`);
      }
      return {
        id: id(asset.id, `${path}.id`),
        name: text(asset.name, `${path}.name`),
        fileHash: asset.fileHash,
        missing,
        main: missing ? "" : text(asset.main, `${path}.main`, 500),
        files: list(asset.files, `${path}.files`, (file, filePath) => {
          const entry = record(file, filePath);
          const original = text(entry.path, `${filePath}.path`, 500);
          if (!isSafePath(original)) {
            throw new PackageError("It contains an unsafe file path.");
          }
          return {
            entry: text(entry.entry, `${filePath}.entry`, 500),
            path: original,
            size: number(entry.size, `${filePath}.size`, 0),
          };
        }),
        thumbnail:
          asset.thumbnail === null
            ? null
            : text(asset.thumbnail, `${path}.thumbnail`),
      };
    }),
  };
}

async function readBundle(
  { name, main, files, fileHash }: Manifest["assets"][number],
  content: Unzipped,
  type: FileAsset["type"],
): Promise<AssetBundle> {
  const damaged = () => new PackageError(`The files of ${name} are damaged.`);
  const bundle: AssetBundle = {
    main,
    files: files.map(({ entry, path, size }) => {
      const data = content[entry] as Uint8Array<ArrayBuffer> | undefined;
      if (!data || data.length !== size) throw damaged();
      return { path, data: new Blob([data]) };
    }),
  };
  // The hash proves that every byte is the same as in the original.
  if (fileHash.length === 64 && (await hashBundle(bundle)) !== fileHash) {
    throw damaged();
  }
  const mainFile = bundle.files.find((file) => file.path === main);
  if (!mainFile) throw damaged();
  const data = await mainFile.data.arrayBuffer();
  if (type === "texture") readImageHeader(data);
  else if (type === "hdri") readHdriHeader(data);
  else readModelFile(data);
  return bundle;
}

export type PackageContent = {
  project: Project;
  assets: PackedAsset[];
  /** Names of files that are not in the package. */
  missing: string[];
  /** Damaged parts of the project that were left out or replaced. */
  warnings: string[];
};

/** Reads and checks a whole package. Nothing is saved here. */
export async function readPackage(data: Uint8Array): Promise<PackageContent> {
  if (data.length > packageLimits.file) {
    throw new PackageError("It is larger than 1 GB.");
  }
  const content = await unzipSafely(data);
  const manifest = readManifest(content["manifest.json"]);
  const projectFile = content["project.json"];
  if (!projectFile) throw new PackageError("Its project is missing.");
  const result = parseProjectText(strFromU8(projectFile));
  if (!result.ok) throw new PackageError(result.message);

  const { project } = result;
  const assets: PackedAsset[] = [];
  const missing: string[] = [];
  for (const asset of project.assets.filter(hasFile)) {
    const packed = manifest.assets.find((item) => item.id === asset.id);
    if (!packed || packed.missing || packed.fileHash !== asset.fileHash) {
      missing.push(asset.name);
      assets.push({ asset, bundle: null, thumbnail: null });
      continue;
    }
    const image = packed.thumbnail
      ? (content[packed.thumbnail] as Uint8Array<ArrayBuffer> | undefined)
      : undefined;
    assets.push({
      asset,
      bundle: await readBundle(packed, content, asset.type),
      thumbnail: image ? new Blob([image], { type: "image/webp" }) : null,
    });
  }
  return { project, assets, missing, warnings: result.warnings };
}
