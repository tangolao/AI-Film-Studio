import {
  choice,
  color,
  fail,
  flag,
  id,
  list,
  number,
  record,
  text,
} from "../project/checks";
import { typeTextures, typeValues, valueLimits } from "./style";
import {
  materialTypes,
  textureFilters,
  textureSlots,
  textureWraps,
  type MaterialKey,
  type MaterialStyle,
  type MaterialValues,
  type ObjectMaterials,
  type PartKey,
  type SceneMaterial,
  type TextureSettings,
} from "./types";

const PART = /^(all|material:\d{1,5}|mesh:\d{1,5})$/;

const knownValues = new Set<string>(Object.values(typeValues).flat());
const knownTextures = new Set<string>(Object.values(typeTextures).flat());

function pair(value: unknown, path: string): [number, number] {
  const items = list(value, path, (item, itemPath) =>
    number(item, itemPath, -10_000, 10_000),
  );
  if (items.length !== 2) fail(path, "must have 2 numbers");
  return [items[0], items[1]];
}

function readValue(key: MaterialKey, value: unknown, path: string) {
  if (key === "color" || key === "emissive") return color(value, path);
  if (key in valueLimits) {
    const [min, max] = valueLimits[key as keyof typeof valueLimits];
    return number(value, path, min, max);
  }
  return flag(value, path);
}

function textureSettings(value: unknown, path: string): TextureSettings {
  const data = record(value, path);
  return {
    assetId: id(data.assetId, `${path}.assetId`),
    offset: pair(data.offset, `${path}.offset`),
    repeat: pair(data.repeat, `${path}.repeat`),
    rotation: number(data.rotation, `${path}.rotation`, -1000, 1000),
    center: pair(data.center, `${path}.center`),
    wrap: choice(data.wrap, textureWraps, `${path}.wrap`),
    filter: choice(data.filter, textureFilters, `${path}.filter`),
    flipY: flag(data.flipY, `${path}.flipY`),
  };
}

export function parseStyle(value: unknown, path: string): MaterialStyle {
  const data = record(value, path);
  const values = Object.entries(record(data.values, `${path}.values`))
    .filter(([key]) => knownValues.has(key))
    .map(([key, item]) => [
      key,
      readValue(key as MaterialKey, item, `${path}.values.${key}`),
    ]);
  const textures = Object.entries(record(data.textures, `${path}.textures`))
    .filter(([slot]) => knownTextures.has(slot))
    .map(([slot, item]) => [
      choice(slot, textureSlots, `${path}.textures`),
      item === null ? null : textureSettings(item, `${path}.textures.${slot}`),
    ]);
  return {
    base: choice(data.base, ["original", "blank"], `${path}.base`),
    type:
      data.type === null
        ? null
        : choice(data.type, materialTypes, `${path}.type`),
    values: Object.fromEntries(values) as Partial<MaterialValues>,
    textures: Object.fromEntries(textures) as MaterialStyle["textures"],
  };
}

export function parseSceneMaterial(
  value: unknown,
  path: string,
): SceneMaterial {
  const data = record(value, path);
  return {
    id: id(data.id, `${path}.id`),
    name: text(data.name, `${path}.name`),
    shared: flag(data.shared, `${path}.shared`),
    style: parseStyle(data.style, `${path}.style`),
    start: data.start === null ? null : parseStyle(data.start, `${path}.start`),
  };
}

export function parseObjectMaterials(
  value: unknown,
  path: string,
): ObjectMaterials {
  return Object.fromEntries(
    Object.entries(record(value, path)).map(([part, item]) => {
      if (!PART.test(part)) fail(`${path}.${part}`, "is not a part of a model");
      return [part as PartKey, id(item, `${path}.${part}`)];
    }),
  );
}
