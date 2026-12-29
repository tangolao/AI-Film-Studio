/* Light colors from a temperature in kelvin. */

export const MIN_KELVIN = 1500;
export const MAX_KELVIN = 12_000;

const clamp = (value: number) => Math.min(255, Math.max(0, Math.round(value)));

/**
 * The color of a glowing body. This common approximation is close enough for
 * the eye, from a candle at 1900 K to a blue sky at 10000 K.
 */
export function kelvinToColor(kelvin: number): string {
  const heat = Math.min(MAX_KELVIN, Math.max(MIN_KELVIN, kelvin)) / 100;
  const red = heat <= 66 ? 255 : 329.698727 * (heat - 60) ** -0.1332047592;
  const green =
    heat <= 66
      ? 99.4708025861 * Math.log(heat) - 161.1195681661
      : 288.1221695283 * (heat - 60) ** -0.0755148492;
  const blue =
    heat >= 66
      ? 255
      : heat <= 19
        ? 0
        : 138.5177312231 * Math.log(heat - 10) - 305.0447927307;
  return `#${[red, green, blue]
    .map((value) => clamp(value).toString(16).padStart(2, "0"))
    .join("")}`;
}

function channels(color: string) {
  return [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
}

/** Blends two colors. Zero gives the first one and one gives the second. */
export function mixColors(from: string, to: string, amount: number): string {
  const [a, b] = [channels(from), channels(to)];
  return `#${a
    .map((value, index) =>
      clamp(value + (b[index] - value) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
