import type { CameraData, Size } from "./types";

/*
 * The geometry of a lens. Focal length, sensor size, and field of view always
 * describe the same thing, so only the first two are saved.
 */

export const DEGREES = 180 / Math.PI;

export const ratioOf = ({ width, height }: Size) => width / height;

/** The largest part of an area that has a given shape. */
export function cropTo(area: Size, ratio: number): Size {
  return ratio >= ratioOf(area)
    ? { width: area.width, height: area.width / ratio }
    : { width: area.height * ratio, height: area.height };
}

type Lens = Pick<CameraData, "focalLength" | "sensor" | "zoom" | "aspect">;

/** The part of the sensor that the picture uses. */
export function usedSensor({ sensor, aspect, zoom }: Omit<Lens, "focalLength">) {
  const { width, height } = cropTo(sensor, ratioOf(aspect));
  return { width: width / zoom, height: height / zoom };
}

/** The angle that a length on the sensor sees, in degrees. */
function angleOf(length: number, focalLength: number) {
  return 2 * Math.atan(length / (2 * focalLength)) * DEGREES;
}

export function fieldOfView(lens: Lens) {
  const { width, height } = usedSensor(lens);
  return {
    horizontal: angleOf(width, lens.focalLength),
    vertical: angleOf(height, lens.focalLength),
  };
}

/** The focal length that gives a vertical field of view, in degrees. */
export function focalLengthFor(
  vertical: number,
  lens: Omit<Lens, "focalLength">,
) {
  return (
    usedSensor(lens).height / (2 * Math.tan(vertical / 2 / DEGREES))
  );
}

/** Half of the picture height at a distance of one meter. */
export function halfHeight(lens: Lens) {
  return usedSensor(lens).height / (2 * lens.focalLength);
}

/**
 * How much a point blurs, from the thin lens formula. The radius of the blur, as
 * a part of the picture height, is `strength * |distance - focus| / distance`.
 */
export function blurStrength(lens: Lens, fStop: number, focus: number) {
  const { focalLength } = lens;
  // A lens cannot focus on something that is nearer than its focal length.
  const focusLength = Math.max(focus * 1000, focalLength * 1.1);
  const diameter =
    focalLength ** 2 / (fStop * (focusLength - focalLength));
  return diameter / 2 / usedSensor(lens).height;
}

/** The nearest and the farthest distance that still look sharp, in meters. */
export function sharpRange(lens: Lens, fStop: number, focus: number) {
  const strength = blurStrength(lens, fStop, focus);
  // One pixel of a picture with 1080 lines.
  const limit = 1 / 1080;
  return {
    near: (focus * strength) / (strength + limit),
    far: strength <= limit ? Infinity : (focus * strength) / (strength - limit),
  };
}
