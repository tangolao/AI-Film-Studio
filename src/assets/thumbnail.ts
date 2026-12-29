import {
  Box3,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";
import { cameraForBox } from "./framing";
import type { LoadedModel } from "./modelLoader";

const WIDTH = 320;
const HEIGHT = 240;
const KEEP_TIME = 5000;

let renderer: WebGLRenderer | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Browsers allow only a few 3D contexts, so this one closes when unused. */
function borrowRenderer() {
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

/** Draws a small picture of a model. Returns null when this is not possible. */
export async function renderThumbnail(
  model: LoadedModel,
): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  try {
    const target = borrowRenderer();
    const scene = new Scene();
    const light = new DirectionalLight("#ffffff", 3);
    light.position.set(4, 7, 5);
    scene.add(new HemisphereLight("#ffffff", "#8a8d90", 1.8), light);
    scene.add(model.scene);
    scene.updateMatrixWorld(true);

    const camera = new PerspectiveCamera(30, WIDTH / HEIGHT);
    const view = cameraForBox(
      new Box3().setFromObject(model.scene, true),
      camera,
    );
    camera.near = view.near;
    camera.far = view.far;
    camera.position.copy(view.position);
    camera.lookAt(view.target);
    camera.updateProjectionMatrix();

    target.render(scene, camera);
    const image = canvasToImage(target.domElement);
    model.scene.removeFromParent();
    return await image;
  } catch {
    // The library shows an icon instead.
    return null;
  }
}
