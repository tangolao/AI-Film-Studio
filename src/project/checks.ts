import type { JsonValue, Vector } from "../scene/types";

/*
 * Small checks for unknown data. Each one returns the value with the right type
 * or throws a SchemaError that names the wrong place.
 */

export class SchemaError extends Error {}

const ID = /^[A-Za-z0-9][\w-]{0,63}$/;
const COLOR = /^#[0-9a-f]{6}$/i;

export function fail(path: string, problem: string): never {
  throw new SchemaError(`${path} ${problem}.`);
}

export function record(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(path, "must be an object");
  }
  return value as Record<string, unknown>;
}

/** Reads a list and checks each item. */
export function list<T>(
  value: unknown,
  path: string,
  read: (item: unknown, path: string) => T,
  max = 100_000,
): T[] {
  if (!Array.isArray(value)) fail(path, "must be a list");
  if (value.length > max) fail(path, "has too many items");
  return value.map((item, index) => read(item, `${path}[${index}]`));
}

/** Reads a text that can be empty. */
export function anyText(value: unknown, path: string, max = 2000): string {
  if (typeof value !== "string") fail(path, "must be a text");
  return value.length <= max ? value : fail(path, "is too long");
}

export function text(value: unknown, path: string, max = 200): string {
  return anyText(value, path, max).trim() === ""
    ? fail(path, "must be a text")
    : (value as string);
}

export function id(value: unknown, path: string): string {
  return typeof value === "string" && ID.test(value)
    ? value
    : fail(path, "is not a valid ID");
}

export function flag(value: unknown, path: string): boolean {
  return typeof value === "boolean" ? value : fail(path, "must be true or false");
}

export function number(
  value: unknown,
  path: string,
  min = -Infinity,
  max = Infinity,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(path, "must be a number");
  }
  if (value < min || value > max) {
    fail(path, `must be between ${min} and ${max}`);
  }
  return value;
}

export function color(value: unknown, path: string): string {
  return typeof value === "string" && COLOR.test(value)
    ? value.toLowerCase()
    : fail(path, "must be a color such as #c9c5bd");
}

export function choice<T extends string>(
  value: unknown,
  options: readonly T[],
  path: string,
): T {
  return (
    options.find((option) => option === value) ??
    fail(path, `must be one of: ${options.join(", ")}`)
  );
}

export function vector(value: unknown, path: string, min?: number): Vector {
  const items = list(value, path, (item, itemPath) =>
    number(item, itemPath, min),
  );
  if (items.length !== 3) fail(path, "must have 3 numbers");
  return [items[0], items[1], items[2]];
}

export function date(value: unknown, path: string): string {
  const time = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isNaN(time)
    ? fail(path, "must be a date")
    : new Date(time).toISOString();
}

function json(value: unknown, path: string, depth: number): JsonValue {
  if (depth > 50) fail(path, "is nested too deeply");
  if (value === null || typeof value === "string") return value;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return number(value, path);
  if (Array.isArray(value)) {
    return list(value, path, (item, itemPath) => json(item, itemPath, depth + 1));
  }
  if (typeof value === "object") return metadata(value, path, depth + 1);
  return fail(path, "must be JSON data");
}

export function metadata(value: unknown, path: string, depth = 0) {
  return Object.fromEntries(
    Object.entries(record(value, path))
      // This key could change how JavaScript objects work.
      .filter(([key]) => key !== "__proto__")
      .map(([key, item]) => [key, json(item, `${path}.${key}`, depth)]),
  );
}
