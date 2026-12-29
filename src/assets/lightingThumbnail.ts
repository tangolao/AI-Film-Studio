import {
  DataUtils,
  HalfFloatType,
  NoToneMapping,
  PerspectiveCamera,
  Scene,
  type DataTexture,
} from "three";
import { LightingStage } from "../lighting/stage";
import type { LightingSetup } from "../lighting/types";
import { borrowRenderer, canvasToImage } from "./thumbnail";

/** Draws the example objects in a lighting. Null means no picture. */
export async function renderLightingThumbnail(
  setup: LightingSetup,
): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  try {
    const gl = borrowRenderer();
    const scene = new Scene();
    const stage = new LightingStage(gl, scene, () => {});
    const camera = new PerspectiveCamera(30, 4 / 3, 0.1, 100);
    camera.position.set(0, 1.5, 6);
    camera.lookAt(0, 0.75, 0);
    stage.show(setup);
    gl.render(scene, camera);
    const image = canvasToImage(gl.domElement);
    stage.dispose();
    gl.toneMapping = NoToneMapping;
    gl.toneMappingExposure = 1;
    return await image;
  } catch {
    return null;
  }
}

const WIDTH = 320;
const HEIGHT = 160;

/** Makes a small normal picture of an HDR image, without a graphics card. */
export async function renderHdriThumbnail(
  texture: DataTexture,
): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const pen = canvas.getContext("2d");
  if (!pen) return null;

  const { data, width, height } = texture.image as {
    data: Uint16Array;
    width: number;
    height: number;
  };
  const isHalf = texture.type === HalfFloatType;
  const picture = pen.createImageData(WIDTH, HEIGHT);
  for (let y = 0; y < HEIGHT; y += 1) {
    const row = Math.floor(((y + 0.5) / HEIGHT) * height);
    // The first row of an HDR file is the top, and of an EXR file the bottom.
    const line = texture.flipY ? row : height - 1 - row;
    for (let x = 0; x < WIDTH; x += 1) {
      const column = Math.floor(((x + 0.5) / WIDTH) * width);
      const from = (line * width + column) * 4;
      const to = (y * WIDTH + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const raw = data[from + channel];
        const value = isHalf ? DataUtils.fromHalfFloat(raw) : raw;
        picture.data[to + channel] =
          255 * (value / (1 + value)) ** (1 / 2.2) * 1.15;
      }
      picture.data[to + 3] = 255;
    }
  }
  pen.putImageData(picture, 0, 0);
  return canvasToImage(canvas);
}
