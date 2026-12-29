import {
  ClampToEdgeWrapping,
  MirroredRepeatWrapping,
  NearestFilter,
  type Object3D,
} from "three";
import type { ImportFile } from "../assets/bundle";
import { originalsOf } from "./binder";
import { originalTexture } from "./runtime";
import { createTextureSettings } from "./style";
import type { PartKey, TextureSettings, TextureSlot } from "./types";

/** Reads a texture inside a model as an image file with its settings. */
export async function readEmbeddedTexture(
  root: Object3D,
  part: PartKey,
  slot: TextureSlot,
): Promise<{ file: ImportFile; settings: TextureSettings } | null> {
  const originals = originalsOf(root);
  if (!originals) return null;
  const { materials, slotsOf } = originals;
  const [kind, number] = part.split(":");
  const index = Number(number ?? 0);
  const original = materials[kind === "mesh" ? (slotsOf[index]?.[0] ?? 0) : index];
  const texture = original && originalTexture(original, slot);
  const image = texture?.image as
    | (CanvasImageSource & { width: number; height: number })
    | undefined;
  if (!texture || !image?.width) return null;

  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d")?.drawImage(image, 0, 0);
  const data = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!data) return null;

  const { offset, repeat, rotation, center, wrapS, magFilter } = texture;
  const name = (texture.name || slot).replace(/[^\p{L}\p{N} _-]+/gu, "");
  return {
    file: { path: `${name || slot}.png`, data },
    settings: {
      ...createTextureSettings(""),
      offset: [offset.x, offset.y],
      repeat: [repeat.x, repeat.y],
      center: [center.x, center.y],
      rotation,
      wrap:
        wrapS === ClampToEdgeWrapping
          ? "clamp"
          : wrapS === MirroredRepeatWrapping
            ? "mirror"
            : "repeat",
      filter: magFilter === NearestFilter ? "sharp" : "smooth",
    },
  };
}
