/** Shows bytes as "820 KB" or "3.4 MB". */
export function formatSize(bytes: number) {
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = value < 10 && unit > 0 ? 1 : 0;
  return `${value.toFixed(digits)} ${units[unit]}`;
}

/** Shows meters with a useful number of digits. */
export function formatLength(meters: number) {
  if (meters > 0 && meters < 0.01) return `${(meters * 1000).toFixed(1)} mm`;
  return `${meters.toFixed(meters < 10 ? 2 : 0)} m`;
}

const numbers = new Intl.NumberFormat("en");

export function formatNumber(value: number) {
  return numbers.format(value);
}
