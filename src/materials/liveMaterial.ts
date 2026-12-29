import { Texture, type Material } from "three";
import {
  applyTexture,
  applyValues,
  createBaseMaterial,
  originalTexture,
  typeOf,
} from "./runtime";
import { typeTextures } from "./style";
import { acquireImage, applySettings, releaseImage } from "./textureCache";
import type { MaterialStyle, TextureSettings, TextureSlot } from "./types";

type LiveTexture = { hash: string; texture: Texture; isReady: boolean };

type Options = {
  original: Material;
  /** True for the shapes of the studio, false for GLTF models. */
  startsAtBottom: boolean;
  /** The file of a texture, or null when it is missing. */
  findHash: (assetId: string) => string | null;
  onTextureError: (hash: string, error: unknown) => void;
  /** Runs when a texture appears later. */
  onChange?: () => void;
};

/**
 * One Three.js material that follows its data. Changes of values and textures
 * update it in place. Another base or type makes a new material.
 */
export class LiveMaterial {
  material: Material;
  private options: Options;
  private kind: string;
  private textures = new Map<TextureSlot, LiveTexture>();
  private loading = new Map<TextureSlot, Promise<unknown>>();
  private isDisposed = false;

  constructor(style: MaterialStyle, options: Options) {
    this.options = options;
    this.kind = `${style.base}-${style.type}`;
    this.material = createBaseMaterial(style, options.original);
    this.sync(style);
  }

  update(style: MaterialStyle) {
    const kind = `${style.base}-${style.type}`;
    if (kind !== this.kind) {
      const old = this.material;
      this.kind = kind;
      this.material = createBaseMaterial(style, this.options.original);
      old.dispose();
    }
    this.sync(style);
  }

  dispose() {
    this.isDisposed = true;
    for (const slot of [...this.textures.keys()]) this.removeTexture(slot);
    // Textures of the original material stay. They belong to the model.
    this.material.dispose();
  }

  /** Waits until all textures are loaded or failed. */
  async whenReady() {
    await Promise.all(this.loading.values());
  }

  private sync(style: MaterialStyle) {
    applyValues(this.material, style, this.options.original);
    const supported = typeTextures[typeOf(this.material)];
    for (const slot of [...this.textures.keys()]) {
      if (!supported.includes(slot)) this.removeTexture(slot);
    }
    for (const slot of supported) this.syncTexture(slot, style);
  }

  private syncTexture(slot: TextureSlot, style: MaterialStyle) {
    const settings = style.textures[slot];
    const hash = settings ? this.options.findHash(settings.assetId) : null;
    const live = this.textures.get(slot);
    if (live && live.hash !== hash) this.removeTexture(slot);

    if (settings && hash) {
      this.useTexture(slot, hash, settings);
      return;
    }
    // The gradient without a texture comes from the values.
    if (slot === "gradient") return;
    const isKept = settings === undefined && style.base === "original";
    applyTexture(
      this.material,
      slot,
      isKept ? originalTexture(this.options.original, slot) : null,
    );
  }

  private useTexture(slot: TextureSlot, hash: string, settings: TextureSettings) {
    const { startsAtBottom, onTextureError, onChange } = this.options;
    let live = this.textures.get(slot);
    if (!live) {
      const added = { hash, texture: new Texture(), isReady: false };
      live = added;
      this.textures.set(slot, added);
      const loading = acquireImage(hash).then(
        (source) => {
          if (this.isDisposed || this.textures.get(slot) !== added) return;
          added.texture.source = source;
          added.texture.needsUpdate = true;
          added.isReady = true;
          applyTexture(this.material, slot, added.texture);
          onChange?.();
        },
        (error: unknown) => onTextureError(hash, error),
      );
      this.loading.set(slot, loading);
    }
    applySettings(live.texture, settings, slot, startsAtBottom);
    applyTexture(this.material, slot, live.isReady ? live.texture : null);
  }

  private removeTexture(slot: TextureSlot) {
    const live = this.textures.get(slot);
    if (!live) return;
    this.textures.delete(slot);
    live.texture.dispose();
    releaseImage(live.hash);
  }
}
