import {
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  MirroredRepeatWrapping,
  NearestFilter,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from "three";
import { loadCheckedFile } from "../assets/modelCache";
import type { TextureSettings, TextureSlot } from "./types";

/*
 * Loads each image once, also when many materials use it. The graphics card
 * also keeps one copy for all textures with the same settings. An image is freed
 * a short time after its last user is gone.
 */

const KEEP_TIME = 15_000;

type ImageSource = Texture["source"];

type Entry = {
  source: Promise<ImageSource>;
  users: number;
  timer?: ReturnType<typeof setTimeout>;
};

const entries = new Map<string, Entry>();

export async function decodeImage(data: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(data);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadSource(hash: string) {
  const { files } = await loadCheckedFile(hash);
  return new Texture(await decodeImage(files[0].data)).source;
}

export function acquireImage(hash: string): Promise<ImageSource> {
  let entry = entries.get(hash);
  if (!entry) {
    entry = { source: loadSource(hash), users: 0 };
    entries.set(hash, entry);
    entry.source.catch(() => entries.delete(hash));
  }
  clearTimeout(entry.timer);
  entry.users += 1;
  return entry.source;
}

export function releaseImage(hash: string) {
  const entry = entries.get(hash);
  if (!entry) return;
  entry.users -= 1;
  if (entry.users > 0) return;
  entry.timer = setTimeout(() => {
    if (entries.get(hash) === entry) entries.delete(hash);
  }, KEEP_TIME);
}

export function cachedImageCount() {
  return entries.size;
}

/** Colors need sRGB. All other textures are plain numbers. */
export function isColorSlot(slot: TextureSlot) {
  return slot === "color" || slot === "emissive";
}

const wraps = {
  repeat: RepeatWrapping,
  mirror: MirroredRepeatWrapping,
  clamp: ClampToEdgeWrapping,
};

/**
 * Applies the settings to a texture. Moving or turning is free, but another wrap
 * or filter needs a new upload to the graphics card.
 */
export function applySettings(
  texture: Texture,
  settings: TextureSettings,
  slot: TextureSlot,
  startsAtBottom: boolean,
) {
  const { offset, repeat, rotation, center, wrap, filter, flipY } = settings;
  texture.offset.set(...offset);
  texture.repeat.set(...repeat);
  texture.rotation = rotation;
  texture.center.set(...center);

  // The gradient of a toon material needs hard steps.
  const isSharp = filter === "sharp" || slot === "gradient";
  const next = {
    wrapS: wraps[wrap],
    wrapT: wraps[wrap],
    magFilter: isSharp ? NearestFilter : LinearFilter,
    minFilter: isSharp ? NearestFilter : LinearMipmapLinearFilter,
    generateMipmaps: !isSharp,
    anisotropy: isSharp ? 1 : 4,
    // GLTF models count the image from the top, and Three.js from the bottom.
    flipY: startsAtBottom !== flipY,
    colorSpace: isColorSlot(slot) ? SRGBColorSpace : NoColorSpace,
  };
  const isChanged = Object.entries(next).some(
    ([key, value]) => (texture as unknown as Record<string, unknown>)[key] !== value,
  );
  if (!isChanged && texture.version > 0) return;
  Object.assign(texture, next);
  texture.needsUpdate = true;
}
