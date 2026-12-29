import {
  CanvasTexture,
  SpriteMaterial,
  SRGBColorSpace,
  type Camera,
  type OrthographicCamera,
  type Sprite,
} from "three";
import type { LightType } from "../../../lighting/types";

/* Small round icons that mark lights and cameras in the 3D view. */

type MarkKind = LightType | "camera";

const SIZE = 96;
const materials = new Map<string, SpriteMaterial>();

function rays(pen: CanvasRenderingContext2D, count: number, from: number) {
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    pen.moveTo(Math.cos(angle) * from, Math.sin(angle) * from);
    pen.lineTo(Math.cos(angle) * (from + 7), Math.sin(angle) * (from + 7));
  }
}

const drawings: Record<MarkKind, (pen: CanvasRenderingContext2D) => void> = {
  directional: (pen) => {
    pen.arc(0, 0, 10, 0, Math.PI * 2);
    rays(pen, 8, 17);
  },
  point: (pen) => {
    pen.arc(0, -5, 13, Math.PI * 0.75, Math.PI * 2.25);
    pen.lineTo(6, 12);
    pen.lineTo(-6, 12);
    pen.closePath();
    pen.moveTo(-5, 19);
    pen.lineTo(5, 19);
  },
  spot: (pen) => {
    pen.moveTo(-6, -17);
    pen.lineTo(6, -17);
    pen.lineTo(17, 8);
    pen.lineTo(-17, 8);
    pen.closePath();
    pen.moveTo(0, 14);
    pen.lineTo(0, 21);
    pen.moveTo(-11, 13);
    pen.lineTo(-14, 19);
    pen.moveTo(11, 13);
    pen.lineTo(14, 19);
  },
  area: (pen) => {
    pen.rect(-17, -13, 34, 20);
    pen.moveTo(-10, 13);
    pen.lineTo(-10, 20);
    pen.moveTo(0, 13);
    pen.lineTo(0, 20);
    pen.moveTo(10, 13);
    pen.lineTo(10, 20);
  },
  hemisphere: (pen) => {
    pen.arc(0, 4, 17, Math.PI, 0);
    pen.closePath();
    pen.moveTo(-11, 12);
    pen.lineTo(11, 12);
  },
  camera: (pen) => {
    pen.rect(-18, -8, 24, 20);
    pen.moveTo(6, -1);
    pen.lineTo(18, -8);
    pen.lineTo(18, 12);
    pen.lineTo(6, 5);
    pen.moveTo(-7, -15);
    pen.arc(-10, -15, 4, 0, Math.PI * 2);
    pen.moveTo(4, -15);
    pen.arc(0, -15, 4, 0, Math.PI * 2);
  },
  ambient: (pen) => {
    pen.arc(0, 0, 6, 0, Math.PI * 2);
    pen.moveTo(17, 0);
    pen.arc(0, 0, 17, 0, Math.PI * 2);
  },
};

/** A light that is off is dark. Every other camera is still in use. */
const dimColor = (type: MarkKind) => (type === "camera" ? "#dfe6f2" : "#84888e");

function draw(type: MarkKind, color: string, isSelected: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const pen = canvas.getContext("2d");
  if (!pen) return canvas;
  pen.translate(SIZE / 2, SIZE / 2);

  pen.beginPath();
  pen.arc(0, 0, 42, 0, Math.PI * 2);
  pen.fillStyle = "rgb(24 25 27 / 86%)";
  pen.fill();
  pen.lineWidth = isSelected ? 6 : 2;
  pen.strokeStyle = isSelected ? "#ffb062" : "rgb(255 255 255 / 45%)";
  pen.stroke();

  pen.beginPath();
  drawings[type](pen);
  pen.lineWidth = 4.5;
  pen.lineCap = "round";
  pen.lineJoin = "round";
  pen.strokeStyle = color;
  pen.stroke();
  return canvas;
}

/** One material for each look. There are only a few, so they stay in memory. */
/** A bright icon means a light that is on, or the main camera. */
export function markIcon(
  type: MarkKind,
  isBright: boolean,
  isSelected: boolean,
): SpriteMaterial {
  const key = `${type}-${isBright}-${isSelected}`;
  let material = materials.get(key);
  if (!material) {
    const map = new CanvasTexture(
      draw(type, isBright ? "#ffe3a8" : dimColor(type), isSelected),
    );
    map.colorSpace = SRGBColorSpace;
    material = new SpriteMaterial({
      map,
      sizeAttenuation: false,
      toneMapped: false,
      fog: false,
      depthTest: false,
    });
    materials.set(key, material);
  }
  return material;
}

const MARK_SIZE = 0.036;

/** Keeps an icon the same size on the screen in every view. */
export function resizeMark(sprite: Sprite, camera: Camera, viewHeight: number) {
  if ("isOrthographicCamera" in camera) {
    const { zoom, top, bottom } = camera as OrthographicCamera;
    sprite.scale.setScalar(((top - bottom) / zoom / viewHeight) * 28);
    return;
  }
  // The size counts in the picture of the camera, so a long lens enlarges it.
  const { fov } = camera as unknown as { fov: number };
  const lens = Math.tan((fov * Math.PI) / 360) / Math.tan((44 * Math.PI) / 360);
  sprite.scale.setScalar(MARK_SIZE * lens * Math.min(1.6, 760 / viewHeight));
}
