import type { TextureFormat, TextureInfo } from "./types";

/* Reads the format and the size from the first bytes of an image file. */

export class ImageFileError extends Error {}

export const MAX_TEXTURE_FILE = 60 * 1024 * 1024;
/** Few graphics cards can show larger images. */
export const MAX_TEXTURE_SIDE = 16_384;
/** Larger textures work, but they need a lot of graphics memory. */
export const LARGE_TEXTURE_SIDE = 4096;

export type ImageHeader = TextureInfo & { format: TextureFormat };

const damaged = () => new ImageFileError("The image is damaged.");

function readJpegSize(view: DataView): TextureInfo {
  let offset = 2;
  while (offset + 9 < view.byteLength) {
    if (view.getUint8(offset) !== 0xff) throw damaged();
    const marker = view.getUint8(offset + 1);
    // These blocks describe the image. The others hold tables or notes.
    const isFrame =
      marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      return {
        height: view.getUint16(offset + 5),
        width: view.getUint16(offset + 7),
      };
    }
    // Fill bytes and restart markers have no length.
    if (marker === 0xff) offset += 1;
    else offset += 2 + view.getUint16(offset + 2);
  }
  throw damaged();
}

function readWebpSize(view: DataView): TextureInfo {
  const kind = view.getUint32(12);
  const uint24 = (offset: number) =>
    view.getUint16(offset, true) | (view.getUint8(offset + 2) << 16);
  // "VP8X", "VP8L", and "VP8 " store the size in different ways.
  if (kind === 0x56503858) {
    return { width: uint24(24) + 1, height: uint24(27) + 1 };
  }
  if (kind === 0x5650384c) {
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (kind === 0x56503820) {
    return {
      width: view.getUint16(26, true) & 0x3fff,
      height: view.getUint16(28, true) & 0x3fff,
    };
  }
  throw damaged();
}

export function readImageHeader(data: ArrayBuffer): ImageHeader {
  const view = new DataView(data);
  let header: ImageHeader | null = null;
  try {
    if (view.getUint32(0) === 0x89504e47 && view.getUint32(12) === 0x49484452) {
      header = {
        format: "png",
        width: view.getUint32(16),
        height: view.getUint32(20),
      };
    } else if (view.getUint16(0) === 0xffd8) {
      header = { format: "jpeg", ...readJpegSize(view) };
    } else if (
      view.getUint32(0) === 0x52494646 &&
      view.getUint32(8) === 0x57454250
    ) {
      header = { format: "webp", ...readWebpSize(view) };
    }
  } catch (error) {
    // A read after the end of the file is a RangeError.
    if (error instanceof ImageFileError) throw error;
    throw damaged();
  }
  if (!header) {
    throw new ImageFileError("Only PNG, JPEG, and WebP images are supported.");
  }
  if (header.width < 1 || header.height < 1) throw damaged();
  if (Math.max(header.width, header.height) > MAX_TEXTURE_SIDE) {
    throw new ImageFileError(
      `The image has ${header.width} × ${header.height} pixels. The limit is ${MAX_TEXTURE_SIDE} on each side.`,
    );
  }
  return header;
}

export function isLargeTexture({ width, height }: TextureInfo) {
  return Math.max(width, height) > LARGE_TEXTURE_SIDE;
}

/** Bytes on the graphics card, together with the smaller copies for distance. */
export function textureMemory({ width, height }: TextureInfo) {
  return Math.round(width * height * 4 * (4 / 3));
}
