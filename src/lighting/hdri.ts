import {
  DataTexture,
  EquirectangularReflectionMapping,
  FloatType,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  RGBAFormat,
} from "three";
import { ImageFileError } from "../assets/imageFile";
import { loadCheckedFile } from "../assets/modelCache";
import type { HdriFormat, TextureInfo } from "../assets/types";

/* Reads HDR environment images. */

export const MAX_HDRI_FILE = 200 * 1024 * 1024;
export const MAX_HDRI_WIDTH = 8192;
/** Larger images work, but they need a lot of graphics memory. */
export const LARGE_HDRI_WIDTH = 4096;

const EXR_MAGIC = 0x762f3101;

const damaged = () => new ImageFileError("The HDR image is damaged.");

function readHdrHeader(data: ArrayBuffer): TextureInfo {
  // The header is text. The size is on its last line.
  const text = new TextDecoder("latin1").decode(data.slice(0, 4096));
  const size = /\n-Y (\d+) \+X (\d+)\n/.exec(text);
  if (!size) {
    throw /\n[+-][XY] \d+ [+-][XY] \d+\n/.test(text)
      ? new ImageFileError("This HDR image is turned or mirrored. Save it upright.")
      : damaged();
  }
  return { height: Number(size[1]), width: Number(size[2]) };
}

function readExrHeader(data: ArrayBuffer): TextureInfo {
  const view = new DataView(data);
  const decoder = new TextDecoder("latin1");
  let offset = 8;
  const readName = () => {
    const start = offset;
    while (view.getUint8(offset) !== 0) offset += 1;
    offset += 1;
    return decoder.decode(data.slice(start, offset - 1));
  };
  for (let name = readName(); name !== ""; name = readName()) {
    readName();
    const size = view.getUint32(offset, true);
    offset += 4;
    if (name === "dataWindow") {
      const [left, top, right, bottom] = [0, 4, 8, 12].map((place) =>
        view.getInt32(offset + place, true),
      );
      return { width: right - left + 1, height: bottom - top + 1 };
    }
    offset += size;
  }
  throw damaged();
}

/** Checks the format and the size before the image is unpacked. */
export function readHdriHeader(
  data: ArrayBuffer,
): TextureInfo & { format: HdriFormat } {
  let header: TextureInfo & { format: HdriFormat };
  try {
    const start = new TextDecoder("latin1").decode(data.slice(0, 2));
    if (start === "#?") header = { format: "hdr", ...readHdrHeader(data) };
    else if (new DataView(data).getUint32(0) === EXR_MAGIC) {
      header = { format: "exr", ...readExrHeader(data) };
    } else throw new ImageFileError("Only HDR and EXR images are supported.");
  } catch (error) {
    if (error instanceof ImageFileError) throw error;
    throw damaged();
  }

  const { width, height } = header;
  if (width < 2 || height < 1) throw damaged();
  if (width > MAX_HDRI_WIDTH) {
    throw new ImageFileError(
      `The image is ${width} pixels wide. The limit is ${MAX_HDRI_WIDTH}.`,
    );
  }
  if (Math.abs(width / height - 2) > 0.02) {
    throw new ImageFileError(
      "An environment image must show the whole surroundings, so it must be twice as wide as high.",
    );
  }
  return header;
}

/** The decoder does not notice when an uncompressed image ends too early. */
function checkFlatPixels(data: ArrayBuffer, { width, height }: TextureInfo) {
  const text = new TextDecoder("latin1").decode(data.slice(0, 4096));
  const size = /\n-Y \d+ \+X \d+\n/.exec(text);
  const start = size ? size.index + size[0].length : 0;
  const [first, second, high] = new Uint8Array(data, start);
  // Compressed lines start with these numbers.
  const isCompressed =
    width >= 8 && width < 32_768 && first === 2 && second === 2 && high < 128;
  if (!isCompressed && data.byteLength - start < width * height * 4) {
    throw damaged();
  }
}

/** The pixels of a decoder, with the size from the checked header. */
function pixels(data: unknown, { width, height }: TextureInfo) {
  return { data: data as Uint16Array<ArrayBuffer>, width, height };
}

/** Unpacks an image. The decoders are large, so they load when needed. */
export async function decodeHdri(data: ArrayBuffer): Promise<DataTexture> {
  const header = readHdriHeader(data);
  try {
    const texture = new DataTexture();
    if (header.format === "hdr") {
      const { HDRLoader } = await import(
        "three/examples/jsm/loaders/HDRLoader.js"
      );
      checkFlatPixels(data, header);
      const image = new HDRLoader().parse(data);
      texture.image = pixels(image.data, header);
      texture.type = HalfFloatType;
      texture.flipY = true;
    } else {
      const { EXRLoader } = await import(
        "three/examples/jsm/loaders/EXRLoader.js"
      );
      const image = new EXRLoader().parse(data);
      if (image.format !== undefined && image.format !== RGBAFormat) {
        throw new ImageFileError("The EXR image needs red, green, and blue.");
      }
      texture.image = pixels(image.data, header);
      texture.type = image.type === FloatType ? FloatType : HalfFloatType;
    }
    texture.format = RGBAFormat;
    texture.colorSpace = LinearSRGBColorSpace;
    texture.mapping = EquirectangularReflectionMapping;
    texture.minFilter = LinearFilter;
    texture.magFilter = LinearFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    return texture;
  } catch (error) {
    if (error instanceof ImageFileError) throw error;
    throw damaged();
  }
}

export async function loadHdri(hash: string): Promise<DataTexture> {
  const { files } = await loadCheckedFile(hash);
  return decodeHdri(await files[0].data.arrayBuffer());
}
