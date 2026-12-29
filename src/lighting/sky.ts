import {
  Color,
  DataTexture,
  DataUtils,
  EquirectangularReflectionMapping,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  RGBAFormat,
  Vector3,
} from "three";
import { sunDirection } from "./direction";
import type { WorldSettings } from "./types";

/*
 * Draws the sky and the reflection rooms as small images of the whole
 * surroundings. The values can be brighter than white, like in an HDR image.
 */

const WIDTH = 256;
const HEIGHT = 128;

type Paint = (direction: Vector3, color: Color) => void;

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function skyPaint({ sky, sun }: Pick<WorldSettings, "sky" | "sun">): Paint {
  const [top, horizon, ground, light] = [
    sky.top,
    sky.horizon,
    sky.ground,
    sun.color,
  ].map((value) => new Color(value));
  const toSun = sunDirection(sun.azimuth, sun.elevation);
  const glow = sun.enabled ? sky.glow : 0;

  return (direction, color) => {
    const { y } = direction;
    if (y >= 0) color.copy(horizon).lerp(top, Math.sqrt(y));
    else color.copy(horizon).lerp(ground, smooth(0, 0.16, -y));

    const near = Math.max(0, direction.dot(toSun));
    const shine = near ** 220 * 6 + near ** 24 * 0.7 + near ** 5 * 0.18;
    // The ground hides the glow below the horizon.
    const visible = y >= 0 ? 1 : 1 - smooth(0, 0.08, -y);
    color.r += light.r * shine * glow * visible;
    color.g += light.g * shine * glow * visible;
    color.b += light.b * shine * glow * visible;
  };
}

/** A soft rectangle of light in a direction. */
type Softbox = {
  toward: [number, number, number];
  width: number;
  height: number;
  color: string;
  strength: number;
};

function roomPaint(
  colors: { top: string; side: string; ground: string },
  boxes: Softbox[],
): Paint {
  const [top, side, ground] = [colors.top, colors.side, colors.ground].map(
    (value) => new Color(value),
  );
  const lights = boxes.map(({ toward, color, ...box }) => {
    const front = new Vector3(...toward).normalize();
    const right = new Vector3(0, 1, 0).cross(front);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    return {
      ...box,
      front,
      right,
      up: front.clone().cross(right),
      color: new Color(color),
    };
  });

  return (direction, color) => {
    const { y } = direction;
    color.copy(side).lerp(y > 0 ? top : ground, smooth(0, 0.7, Math.abs(y)));
    for (const { front, right, up, width, height, ...box } of lights) {
      const depth = direction.dot(front);
      if (depth <= 0) continue;
      const x = Math.abs(direction.dot(right) / depth);
      const z = Math.abs(direction.dot(up) / depth);
      const inside =
        (1 - smooth(width * 0.8, width, x)) *
        (1 - smooth(height * 0.8, height, z));
      color.r += box.color.r * box.strength * inside;
      color.g += box.color.g * box.strength * inside;
      color.b += box.color.b * box.strength * inside;
    }
  };
}

const rooms: Record<"studio" | "room" | "neutral", Paint> = {
  studio: roomPaint({ top: "#7d8187", side: "#5a5d62", ground: "#3a3b3e" }, [
    { toward: [1, 0.9, 1], width: 0.55, height: 0.4, color: "#ffffff", strength: 7 },
    { toward: [-1.4, 0.4, 0.6], width: 0.3, height: 0.8, color: "#e4eeff", strength: 3 },
    { toward: [0.2, 0.8, -1.2], width: 0.7, height: 0.18, color: "#fff3e0", strength: 5 },
  ]),
  room: roomPaint({ top: "#a8927a", side: "#8a715a", ground: "#5e4331" }, [
    { toward: [-0.5, 0.3, -1], width: 0.4, height: 0.35, color: "#dcecff", strength: 5 },
    { toward: [0.6, 1, 0.5], width: 0.25, height: 0.25, color: "#ffd9a6", strength: 6 },
    { toward: [1.2, 0.2, -0.4], width: 0.2, height: 0.25, color: "#ffc27d", strength: 3 },
  ]),
  neutral: roomPaint({ top: "#e6e6e6", side: "#c4c4c4", ground: "#8c8c8c" }, []),
};

export function createPanorama(paint: Paint): DataTexture {
  const data = new Uint16Array(WIDTH * HEIGHT * 4);
  const direction = new Vector3();
  const color = new Color();
  const one = DataUtils.toHalfFloat(1);

  for (let y = 0; y < HEIGHT; y += 1) {
    const latitude = ((y + 0.5) / HEIGHT - 0.5) * Math.PI;
    for (let x = 0; x < WIDTH; x += 1) {
      const longitude = ((x + 0.5) / WIDTH - 0.5) * Math.PI * 2;
      direction.set(
        Math.cos(latitude) * Math.cos(longitude),
        Math.sin(latitude),
        Math.cos(latitude) * Math.sin(longitude),
      );
      paint(direction, color);
      const place = (y * WIDTH + x) * 4;
      data[place] = DataUtils.toHalfFloat(color.r);
      data[place + 1] = DataUtils.toHalfFloat(color.g);
      data[place + 2] = DataUtils.toHalfFloat(color.b);
      data[place + 3] = one;
    }
  }
  const texture = new DataTexture(data, WIDTH, HEIGHT, RGBAFormat, HalfFloatType);
  texture.mapping = EquirectangularReflectionMapping;
  texture.colorSpace = LinearSRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** Everything that decides how a drawn panorama looks, as a short text. */
export function panoramaKey(
  source: "sky" | keyof typeof rooms,
  { sky, sun }: WorldSettings,
) {
  if (source !== "sky") return source;
  const { enabled, color, azimuth, elevation } = sun;
  return JSON.stringify([sky, enabled, color, azimuth, elevation]);
}

export function paintPanorama(
  source: "sky" | keyof typeof rooms,
  world: WorldSettings,
) {
  return createPanorama(source === "sky" ? skyPaint(world) : rooms[source]);
}
