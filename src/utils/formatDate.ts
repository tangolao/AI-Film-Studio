const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const absolute = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
});

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Shows recent dates as "5 minutes ago" and older ones as a full date. */
export function formatDate(date: string, now = Date.now()) {
  const age = now - Date.parse(date);
  if (age < MINUTE) return "just now";
  if (age < HOUR) return relative.format(-Math.floor(age / MINUTE), "minute");
  if (age < DAY) return relative.format(-Math.floor(age / HOUR), "hour");
  return absolute.format(new Date(date));
}

export function formatFullDate(date: string) {
  return absolute.format(new Date(date));
}
