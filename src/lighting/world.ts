import {
  Color,
  DirectionalLight,
  Fog,
  FogExp2,
  Group,
  HemisphereLight,
  PMREMGenerator,
  type DataTexture,
  type Scene,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { sunDirection } from "./direction";
import { loadHdri } from "./hdri";
import { applyShadow } from "./runtime";
import { paintPanorama, panoramaKey } from "./sky";
import type { WorldSettings } from "./types";

type WorldOptions = {
  /** The side and top views are far away, so fog would hide everything. */
  hasFog: boolean;
  /** Leaves out the background, for a transparent image. */
  isTransparent: boolean;
};

type WorldCallbacks = {
  /** The file of an HDR image, or null when it is missing. */
  findHash: (assetId: string) => string | null;
  onError: (hash: string, error: unknown) => void;
  /** Runs when an image appears later. */
  onChange: () => void;
};

type Panorama = {
  key: string;
  texture: Texture;
  /** The version for reflections, made when it is needed. */
  light: WebGLRenderTarget | null;
};

/**
 * Applies the world settings to a Three.js scene: background, sun, sky light,
 * reflections, and fog. The 3D view and the previews use the same class. Large
 * images are made only when the settings that they depend on change.
 */
export class World {
  readonly group = new Group();
  private ambient = new HemisphereLight();
  readonly sun = new DirectionalLight();
  private generator: PMREMGenerator;
  private panoramas = new Map<string, Panorama>();
  private image: { hash: string; texture: DataTexture | null } | null = null;
  private last: { world: WorldSettings; options: WorldOptions } | null = null;
  private isDisposed = false;
  private scene: Scene;
  private callbacks: WorldCallbacks;

  constructor(gl: WebGLRenderer, scene: Scene, callbacks: WorldCallbacks) {
    this.scene = scene;
    this.callbacks = callbacks;
    this.generator = new PMREMGenerator(gl);
    this.group.add(this.ambient, this.sun, this.sun.target);
  }

  update(world: WorldSettings, options: WorldOptions) {
    this.last = { world, options };
    const { ambient, sun, fog } = world;

    this.ambient.color.set(ambient.color);
    this.ambient.groundColor.set(ambient.groundColor);
    this.ambient.intensity = ambient.intensity;

    this.sun.visible = sun.enabled;
    this.sun.color.set(sun.color);
    this.sun.intensity = sun.intensity;
    // Far enough that the whole shadow area is in front of the sun.
    const distance = Math.max(10, sun.shadow.far / 2);
    this.sun.position
      .copy(sunDirection(sun.azimuth, sun.elevation))
      .multiplyScalar(distance);
    applyShadow(this.sun, sun.shadow);

    this.updateImage(world);
    this.updateSurroundings(world, options);
    if (!options.hasFog || fog.mode === "none") this.scene.fog = null;
    else if (fog.mode === "linear") {
      this.scene.fog = new Fog(fog.color, fog.near, Math.max(fog.near + 0.01, fog.far));
    } else this.scene.fog = new FogExp2(fog.color, fog.density);
  }

  dispose() {
    this.isDisposed = true;
    this.scene.background = null;
    this.scene.environment = null;
    this.scene.fog = null;
    for (const panorama of this.panoramas.values()) freePanorama(panorama);
    this.panoramas.clear();
    this.image?.texture?.dispose();
    this.sun.dispose();
    this.generator.dispose();
  }

  /** Loads the HDR image. Until then the scene shows its color. */
  private updateImage({ image, background, reflections }: WorldSettings) {
    const isUsed = background.mode === "image" || reflections.source === "image";
    const hash = isUsed && image ? this.callbacks.findHash(image) : null;
    if (this.image?.hash === hash) return;

    // The panorama owns the texture as soon as there is one.
    this.image = hash ? { hash, texture: null } : null;
    if (!hash || !this.image) return;
    const current = this.image;
    loadHdri(hash).then(
      (texture) => {
        if (this.isDisposed || this.image !== current) {
          texture.dispose();
          return;
        }
        current.texture = texture;
        if (this.last) this.update(this.last.world, this.last.options);
        this.callbacks.onChange();
      },
      (error: unknown) => this.callbacks.onError(hash, error),
    );
  }

  private findPanorama(
    source: "sky" | "image" | "studio" | "room" | "neutral",
    world: WorldSettings,
  ): Panorama | null {
    if (source === "image") {
      const { hash = "", texture = null } = this.image ?? {};
      if (!texture) return null;
      return this.keepPanorama(hash, () => texture);
    }
    return this.keepPanorama(panoramaKey(source, world), () =>
      paintPanorama(source, world),
    );
  }

  private keepPanorama(key: string, create: () => Texture) {
    let panorama = this.panoramas.get(key);
    if (!panorama) {
      panorama = { key, texture: create(), light: null };
      this.panoramas.set(key, panorama);
    }
    return panorama;
  }

  private updateSurroundings(world: WorldSettings, options: WorldOptions) {
    const { background, reflections } = world;
    const { scene } = this;
    const used = new Set<string>();

    const shown =
      background.mode === "sky" || background.mode === "image"
        ? this.findPanorama(background.mode, world)
        : null;
    if (shown) used.add(shown.key);
    if (options.isTransparent || background.mode === "none") {
      scene.background = null;
    } else scene.background = shown?.texture ?? new Color(background.color);
    scene.backgroundIntensity = background.intensity;
    scene.backgroundBlurriness = background.blur;

    const source =
      reflections.source === "none"
        ? null
        : this.findPanorama(reflections.source, world);
    if (source) {
      used.add(source.key);
      source.light ??= this.generator.fromEquirectangular(source.texture);
    }
    scene.environment = source?.light?.texture ?? null;
    scene.environmentIntensity = reflections.intensity;

    // The sun is part of the drawn sky, so the sky cannot turn alone.
    const turn = (reflections.rotation * Math.PI) / 180;
    scene.backgroundRotation.y = background.mode === "sky" ? 0 : turn;
    scene.environmentRotation.y = reflections.source === "sky" ? 0 : turn;

    for (const [key, panorama] of this.panoramas) {
      if (used.has(key)) continue;
      freePanorama(panorama);
      this.panoramas.delete(key);
      // A freed image must load again before its next use.
      if (this.image?.hash === key) this.image = null;
    }
  }
}

function freePanorama({ texture, light }: Panorama) {
  texture.dispose();
  light?.dispose();
}
