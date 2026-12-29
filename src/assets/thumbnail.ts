import {
  Box3,
  BoxGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import { findTextureHash, reportTextureError } from "../materials/binder";
import { LiveMaterial } from "../materials/liveMaterial";
import { previewOriginal } from "../materials/primitives";
import { decodeImage } from "../materials/textureCache";
import type { MaterialStyle } from "../materials/types";
import { cameraForBox } from "./framing";
import { ImageFileError } from "./imageFile";
import type { LoadedModel } from "./modelLoader";

const WIDTH = 320;
const HEIGHT = 240;
const KEEP_TIME = 5000;

let renderer: WebGLRenderer | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Browsers allow only a few 3D contexts, so this one closes when unused. */
export function borrowRenderer() {
  renderer ??= new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(WIDTH, HEIGHT, false);
  clearTimeout(timer);
  timer = setTimeout(() => {
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer = null;
  }, KEEP_TIME);
  return renderer;
}

export function canvasToImage(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
}

/** Draws an object with neutral light. */
async function drawObject(
  object: Object3D,
  box = new Box3().setFromObject(object, true),
): Promise<Blob | null> {
  const target = borrowRenderer();
  const scene = new Scene();
  const light = new DirectionalLight("#ffffff", 3);
  light.position.set(4, 7, 5);
  scene.add(new HemisphereLight("#ffffff", "#8a8d90", 1.8), light, object);
  scene.updateMatrixWorld(true);

  const camera = new PerspectiveCamera(30, WIDTH / HEIGHT);
  const view = cameraForBox(box, camera);
  camera.near = view.near;
  camera.far = view.far;
  camera.position.copy(view.position);
  camera.lookAt(view.target);
  camera.updateProjectionMatrix();

  target.render(scene, camera);
  const image = canvasToImage(target.domElement);
  object.removeFromParent();
  return image;
}

/** Draws a small picture of a model. Returns null when this is not possible. */
export async function renderThumbnail({
  scene,
}: LoadedModel): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  // The library shows an icon instead of a missing picture.
  return drawObject(scene).catch(() => null);
}

/** Draws a ball with a material. */
export async function renderMaterialThumbnail(
  style: MaterialStyle,
): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const live = new LiveMaterial(style, {
    original: previewOriginal,
    startsAtBottom: true,
    findHash: findTextureHash,
    onTextureError: reportTextureError,
  });
  const ball = new Mesh(new SphereGeometry(1, 48, 32), live.material);
  const group = new Group().add(ball);
  // Clear materials need something behind them to be visible.
  const stripe = new MeshBasicMaterial({ color: "#e08a3c" });
  const bar = new BoxGeometry(0.35, 2.6, 0.1);
  if (style.values.transmission) {
    for (const x of [-1.5, -0.8, -0.1]) {
      const mesh = new Mesh(bar, stripe);
      mesh.position.set(x, -0.5, -2);
      group.add(mesh);
    }
  }
  try {
    await live.whenReady();
    const box = new Box3(new Vector3(-0.6, -0.6, -0.6), new Vector3(0.6, 0.6, 0.6));
    return await drawObject(group, box);
  } catch {
    return null;
  } finally {
    ball.geometry.dispose();
    bar.dispose();
    stripe.dispose();
    live.dispose();
  }
}

/** Makes a small copy of an image. This also proves that it can be opened. */
export async function renderImageThumbnail(data: Blob): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  let image: HTMLImageElement;
  try {
    image = await decodeImage(data);
  } catch {
    throw new ImageFileError("The image is damaged.");
  }
  const { naturalWidth, naturalHeight } = image;
  const size = Math.min(1, WIDTH / Math.max(naturalWidth, naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * size));
  canvas.height = Math.max(1, Math.round(naturalHeight * size));
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvasToImage(canvas);
}
