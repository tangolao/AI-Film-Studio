import {
  Color,
  DataTexture,
  DoubleSide,
  FrontSide,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
  Texture,
  Vector2,
  type Material,
} from "three";
import {
  defaultValues,
  typeTextures,
  typeValues,
  type OriginalMaterial,
} from "./style";
import type {
  MaterialKey,
  MaterialStyle,
  MaterialType,
  MaterialValues,
  TextureSlot,
} from "./types";

/* Turns material data into Three.js materials and back. */

/** Three.js materials differ, so the values are read and set by name. */
type AnyMaterial = Material & Record<string, unknown>;

export const slotProperties: Record<TextureSlot, string> = {
  color: "map",
  normal: "normalMap",
  roughness: "roughnessMap",
  metalness: "metalnessMap",
  ao: "aoMap",
  emissive: "emissiveMap",
  alpha: "alphaMap",
  bump: "bumpMap",
  displacement: "displacementMap",
  gradient: "gradientMap",
};

/** Values with the same meaning but another name in Three.js. */
const names: Partial<Record<MaterialKey, string>> = {
  aoIntensity: "aoMapIntensity",
  doubleSided: "side",
};
const propertyOf = (key: MaterialKey) => names[key] ?? key;

/** A change of these values needs another shader. */
const shaderKeys: MaterialKey[] = [
  "transparent",
  "alphaTest",
  "doubleSided",
  "flatShading",
];

export function typeOf(material: Material): MaterialType {
  if (material instanceof MeshPhysicalMaterial) return "physical";
  if (material instanceof MeshStandardMaterial) return "standard";
  if (material instanceof MeshToonMaterial) return "toon";
  return material instanceof MeshBasicMaterial ? "unlit" : "standard";
}

function readValue(material: AnyMaterial, key: MaterialKey) {
  const value = material[propertyOf(key)];
  if (key === "doubleSided") return value === DoubleSide;
  if (value instanceof Color) return `#${value.getHexString()}`;
  if (value instanceof Vector2) return Math.abs(value.x);
  return value ?? defaultValues[key];
}

/** Describes a Three.js material for the inspector. */
export function describeMaterial(source: Material): OriginalMaterial {
  const material = source as AnyMaterial;
  const type = typeOf(source);
  const values = { ...defaultValues } as Record<MaterialKey, unknown>;
  for (const key of typeValues[type]) {
    if (key !== "bands" && key !== "shade") {
      values[key] = readValue(material, key);
    }
  }
  const textures = typeTextures[type].flatMap((slot) => {
    const texture = material[slotProperties[slot]];
    if (!(texture instanceof Texture)) return [];
    const image = texture.image as { width?: number; height?: number } | null;
    const size = image?.width ? `${image.width} × ${image.height}` : "";
    return [[slot, [texture.name, size].filter(Boolean).join(", ")]];
  });
  return {
    name: source.name,
    type,
    values: values as MaterialValues,
    hasPaint: source.vertexColors,
    textures: Object.fromEntries(textures),
  };
}

const gradients = new Map<string, DataTexture>();

/** The light steps of a toon material, from dark to bright. */
export function gradientTexture(bands: number, shade: number) {
  const count = Math.max(2, Math.round(bands));
  const key = `${count}-${shade.toFixed(2)}`;
  let texture = gradients.get(key);
  if (!texture) {
    const steps = Uint8Array.from({ length: count }, (_, step) =>
      Math.round((shade + ((1 - shade) * step) / (count - 1)) * 255),
    );
    texture = new DataTexture(steps, count, 1, RedFormat);
    texture.minFilter = NearestFilter;
    texture.magFilter = NearestFilter;
    texture.needsUpdate = true;
    // These textures have a few bytes and are used again, so they stay.
    gradients.set(key, texture);
  }
  return texture;
}

function writeValue(
  material: AnyMaterial,
  key: MaterialKey,
  value: MaterialValues[MaterialKey],
) {
  const property = propertyOf(key);
  const current = material[property];
  if (key === "doubleSided") material.side = value ? DoubleSide : FrontSide;
  else if (current instanceof Color) current.set(value as string);
  else if (current instanceof Vector2) {
    // Some files turn the green direction around. Keep that.
    current.set(
      (Math.sign(current.x) || 1) * (value as number),
      (Math.sign(current.y) || 1) * (value as number),
    );
  } else material[property] = value;
}

/** Copies one property from the original, also when it has no exact value here. */
function copyProperty(
  from: AnyMaterial,
  to: AnyMaterial,
  property: string,
) {
  const value = from[property];
  const current = to[property];
  if (value === undefined || current === undefined) return;
  if (current instanceof Color) current.copy(value as Color);
  else if (current instanceof Vector2) current.copy(value as Vector2);
  else to[property] = value;
}

const classes = {
  standard: MeshStandardMaterial,
  physical: MeshPhysicalMaterial,
  toon: MeshToonMaterial,
  unlit: MeshBasicMaterial,
};

/** Settings that are not in the inspector but matter for every type. */
const sharedProperties = [
  "vertexColors",
  "fog",
  "depthTest",
  "depthWrite",
  "alphaHash",
  "premultipliedAlpha",
  "polygonOffset",
  "polygonOffsetFactor",
  "polygonOffsetUnits",
  "side",
  "wireframe",
  "envMapIntensity",
  "displacementBias",
  "normalMapType",
];

/** Makes the starting material of a style, before its values and textures. */
export function createBaseMaterial(
  { base, type }: Pick<MaterialStyle, "base" | "type">,
  original: Material,
): Material {
  const originalType = typeOf(original);
  const nextType = type ?? (base === "original" ? originalType : "standard");

  // A copy keeps everything, also what the studio does not know.
  if (base === "original" && nextType === originalType) return original.clone();

  const material = new classes[nextType]() as unknown as AnyMaterial;
  material.name = original.name;
  if (base === "original") {
    const source = original as AnyMaterial;
    const properties = [
      ...sharedProperties,
      ...typeValues[nextType].map(propertyOf),
      ...typeTextures[nextType].map((slot) => slotProperties[slot]),
    ];
    for (const property of properties) {
      copyProperty(source, material, property);
    }
  }
  return material;
}

/** Writes all values of a style. Values without a change come from the base. */
export function applyValues(
  target: Material,
  style: MaterialStyle,
  original: Material,
) {
  const material = target as AnyMaterial;
  const source = original as AnyMaterial;
  const type = typeOf(target);
  const before = shaderKeys.map((key) => material[propertyOf(key)]);

  for (const key of typeValues[type]) {
    if (key === "bands" || key === "shade") continue;
    const property = propertyOf(key);
    const value = style.values[key];
    const isFromModel =
      style.base === "original" && source[property] !== undefined;
    if (isFromModel) copyProperty(source, material, property);
    if (value !== undefined) writeValue(material, key, value);
    else if (!isFromModel) writeValue(material, key, defaultValues[key]);
  }

  const { bands = defaultValues.bands, shade = defaultValues.shade } =
    style.values;
  if (type === "toon" && !style.textures.gradient) {
    material.gradientMap = gradientTexture(bands, shade);
  }
  const isChanged = shaderKeys.some((key, index) => {
    const now = material[propertyOf(key)];
    // Only turning the alpha test on or off changes the shader.
    return key === "alphaTest"
      ? (now as number) > 0 !== (before[index] as number) > 0
      : now !== before[index];
  });
  if (isChanged) material.needsUpdate = true;
}

/** Puts a texture into a slot, or the texture of the model, or none. */
export function applyTexture(
  target: Material,
  slot: TextureSlot,
  texture: Texture | null,
) {
  const material = target as AnyMaterial;
  const property = slotProperties[slot];
  if (material[property] === undefined || material[property] === texture) return;
  material[property] = texture;
  material.needsUpdate = true;
}

export function originalTexture(original: Material, slot: TextureSlot) {
  const texture = (original as AnyMaterial)[slotProperties[slot]];
  return texture instanceof Texture ? texture : null;
}

