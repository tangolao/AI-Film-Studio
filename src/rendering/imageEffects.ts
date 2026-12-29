import {
  Color,
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  Matrix4,
  NoBlending,
  ShaderMaterial,
  UnsignedIntType,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type IUniform,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import {
  brightFragment,
  depthOfFieldFragment,
  finishFragment,
  growFragment,
  occlusionBlendFragment,
  occlusionFragment,
  quadVertex,
  shrinkFragment,
} from "./shaders";
import type { EffectSettings, RenderSettings, ToneMappingName } from "./types";

/** The names of the functions in the Three.js shaders. */
const toneFunctions: Record<ToneMappingName, string | null> = {
  aces: "ACESFilmicToneMapping",
  agx: "AgXToneMapping",
  neutral: "NeutralToneMapping",
  cineon: "CineonToneMapping",
  reinhard: "ReinhardToneMapping",
  linear: "LinearToneMapping",
  none: null,
};

/** The smallest glow is about this many pixels high, at every image size. */
const SMALLEST_GLOW = 12;

/** True when the image needs more than the normal rendering. */
export function hasEffects(
  effects: EffectSettings,
  withHeavy: boolean,
  blur: FocusBlur | null,
) {
  const { bloom, occlusion, color, grade, vignette } = effects;
  return (
    (bloom.enabled && bloom.strength > 0) ||
    (withHeavy && (occlusion.enabled || blur !== null)) ||
    Object.values(color).some((value) => value !== 0) ||
    grade.strength > 0 ||
    vignette.strength > 0
  );
}

function createMaterial(
  fragmentShader: string,
  uniforms: Record<string, unknown>,
) {
  return new ShaderMaterial({
    vertexShader: quadVertex,
    fragmentShader,
    uniforms: Object.fromEntries(
      Object.entries(uniforms).map(([key, value]) => [key, { value }]),
    ) as Record<string, IUniform>,
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
    toneMapped: false,
  });
}

/** Blur by distance. Sizes are parts of the picture height. */
export type FocusBlur = {
  /** The distance that is sharp, in meters. */
  distance: number;
  /** How deep the completely sharp area is, in meters. */
  range: number;
  /** The radius of the blur for something very far away. */
  strength: number;
  max: number;
};

type Frame = {
  settings: RenderSettings;
  samples: number;
  withHeavy: boolean;
  /** A plain color behind the image, or null for a transparent one. */
  background: Color | null;
  /** Null leaves everything sharp. */
  blur: FocusBlur | null;
  /** The size of the picture in pixels. */
  size: Vector2;
};

/**
 * Draws a scene into a large image, applies the effects, and shows the result.
 * These effects only see the finished image. They are not real light.
 */
export class ImageEffects {
  private quad = new FullScreenQuad();
  private target: WebGLRenderTarget | null = null;
  private spare: WebGLRenderTarget | null = null;
  private occlusionTarget: WebGLRenderTarget | null = null;
  private glows: WebGLRenderTarget[] = [];
  private largeGlows: WebGLRenderTarget[] = [];
  private inverseProjection = new Matrix4();

  private occlusion = createMaterial(occlusionFragment, {
    tDepth: null,
    inverseProjection: this.inverseProjection,
    projection: new Matrix4(),
    pixel: new Vector2(),
    radius: 1,
  });
  private occlusionBlend = createMaterial(occlusionBlendFragment, {
    tScene: null,
    tOcclusion: null,
    tDepth: null,
    inverseProjection: this.inverseProjection,
    pixel: new Vector2(),
    strength: 1,
    radius: 1,
  });
  private focus = createMaterial(depthOfFieldFragment, {
    tScene: null,
    tDepth: null,
    inverseProjection: this.inverseProjection,
    pixel: new Vector2(),
    focus: 5,
    range: 1,
    strength: 1,
    maxBlur: 1,
  });
  private bright = createMaterial(brightFragment, {
    tScene: null,
    pixel: new Vector2(),
    threshold: 1,
  });
  private shrink = createMaterial(shrinkFragment, {
    tScene: null,
    pixel: new Vector2(),
  });
  private grow = createMaterial(growFragment, {
    tScene: null,
    tSharp: null,
    pixel: new Vector2(),
    radius: 0.5,
  });
  private finish = createMaterial(finishFragment, {
    tScene: null,
    tBloom: null,
    toneMappingExposure: 1,
    bloom: 0,
    background: new Vector4(),
    brightness: 0,
    contrast: 0,
    saturation: 0,
    warmth: 0,
    shadowTint: new Color(),
    highlightTint: new Color(),
    grade: 0,
    vignette: 0,
    softness: 0.5,
    aspect: 1,
  });

  render(gl: WebGLRenderer, scene: Scene, camera: Camera, frame: Frame) {
    const { settings, samples, withHeavy, blur, background, size } = frame;
    const { effects } = settings;
    const pixel = new Vector2(1 / size.x, 1 / size.y);
    const target = this.prepareTarget(
      size,
      Math.min(samples, gl.capabilities.maxSamples),
    );
    this.inverseProjection.copy(camera.projectionMatrixInverse);

    gl.setRenderTarget(target);
    const clearColor = gl.getClearColor(new Color());
    const clearAlpha = gl.getClearAlpha();
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.render(scene, camera);
    gl.setClearColor(clearColor, clearAlpha);

    let image = target.texture;
    const { occlusion, bloom } = effects;
    if (withHeavy && occlusion.enabled) {
      this.occlusionTarget ??= createTarget(size);
      this.occlusion.uniforms.projection.value = camera.projectionMatrix;
      this.draw(gl, this.occlusion, this.occlusionTarget, {
        tDepth: target.depthTexture,
        pixel,
        radius: occlusion.radius,
      });
      image = this.draw(gl, this.occlusionBlend, this.nextTarget(size, image), {
        tScene: image,
        tOcclusion: this.occlusionTarget.texture,
        tDepth: target.depthTexture,
        pixel,
        strength: occlusion.strength,
        radius: occlusion.radius,
      });
    } else this.occlusionTarget = free(this.occlusionTarget);

    if (withHeavy && blur) {
      image = this.draw(gl, this.focus, this.nextTarget(size, image), {
        tScene: image,
        tDepth: target.depthTexture,
        pixel,
        focus: blur.distance,
        range: blur.range,
        strength: blur.strength * size.y,
        maxBlur: blur.max * size.y,
      });
    }

    const isGlowing = bloom.enabled && bloom.strength > 0;
    const glow = isGlowing ? this.drawBloom(gl, image, size, effects) : null;
    if (!isGlowing) this.freeBloom();

    this.setToneMapping(settings.toneMapping);
    const { color, grade, vignette } = effects;
    const uniforms = this.finish.uniforms;
    uniforms.shadowTint.value.set(grade.shadows);
    uniforms.highlightTint.value.set(grade.highlights);
    if (background) {
      const { r, g, b } = background.clone().convertLinearToSRGB();
      uniforms.background.value.set(r, g, b, 1);
    } else uniforms.background.value.set(0, 0, 0, 0);
    this.draw(gl, this.finish, null, {
      tScene: image,
      tBloom: glow,
      toneMappingExposure: settings.exposure,
      bloom: isGlowing ? bloom.strength : 0,
      ...color,
      grade: grade.strength,
      vignette: vignette.strength,
      softness: vignette.softness,
      aspect: size.x / size.y,
    });
  }

  /** Frees the memory of the graphics card. The next image makes it again. */
  free() {
    this.target?.depthTexture?.dispose();
    this.target = free(this.target);
    this.spare = free(this.spare);
    this.occlusionTarget = free(this.occlusionTarget);
    this.freeBloom();
  }

  dispose() {
    this.free();
    for (const material of [
      this.occlusion,
      this.occlusionBlend,
      this.focus,
      this.bright,
      this.shrink,
      this.grow,
      this.finish,
    ]) {
      material.dispose();
    }
    this.quad.dispose();
  }

  private prepareTarget(size: Vector2, samples: number) {
    const { target } = this;
    if (
      target?.width === size.x &&
      target.height === size.y &&
      target.samples === samples
    ) {
      return target;
    }
    this.free();
    const next = createTarget(size, samples);
    next.depthBuffer = true;
    next.depthTexture = new DepthTexture(size.x, size.y, UnsignedIntType);
    this.target = next;
    return next;
  }

  /** An image to draw in that is not the current one. */
  private nextTarget(size: Vector2, current: Texture) {
    // The blurred occlusion is already in the spare image, so its own is free.
    if (this.spare?.texture === current && this.occlusionTarget) {
      return this.occlusionTarget;
    }
    this.spare ??= createTarget(size);
    return this.spare;
  }

  private drawBloom(
    gl: WebGLRenderer,
    image: Texture,
    size: Vector2,
    { bloom }: EffectSettings,
  ): Texture {
    if (this.glows.length === 0) {
      const next = size.clone();
      const steps = Math.max(2, Math.round(Math.log2(size.y / SMALLEST_GLOW)));
      for (let step = 0; step < steps; step += 1) {
        next.multiplyScalar(0.5).floor().max(new Vector2(2, 2));
        this.glows.push(createTarget(next));
        if (step < steps - 1) this.largeGlows.push(createTarget(next));
      }
    }
    const pixelOf = ({ width, height }: { width: number; height: number }) =>
      new Vector2(1 / width, 1 / height);

    this.draw(gl, this.bright, this.glows[0], {
      tScene: image,
      pixel: new Vector2(1 / size.x, 1 / size.y),
      threshold: bloom.threshold,
    });
    for (let step = 1; step < this.glows.length; step += 1) {
      const from = this.glows[step - 1];
      this.draw(gl, this.shrink, this.glows[step], {
        tScene: from.texture,
        pixel: pixelOf(from),
      });
    }
    let glow = this.glows[this.glows.length - 1];
    for (let step = this.glows.length - 2; step >= 0; step -= 1) {
      this.draw(gl, this.grow, this.largeGlows[step], {
        tScene: glow.texture,
        tSharp: this.glows[step].texture,
        pixel: pixelOf(glow),
        radius: 0.3 + bloom.radius * 0.6,
      });
      glow = this.largeGlows[step];
    }
    return glow.texture;
  }

  private freeBloom() {
    [...this.glows, ...this.largeGlows].forEach((target) => target.dispose());
    this.glows = [];
    this.largeGlows = [];
  }

  private setToneMapping(name: ToneMappingName) {
    const next = toneFunctions[name];
    if (this.finish.defines.TONE_MAPPING === (next ?? undefined)) return;
    this.finish.defines = next ? { TONE_MAPPING: next } : {};
    this.finish.needsUpdate = true;
  }

  private draw(
    gl: WebGLRenderer,
    material: ShaderMaterial,
    target: WebGLRenderTarget | null,
    values: Record<string, unknown>,
  ): Texture {
    for (const [key, value] of Object.entries(values)) {
      material.uniforms[key].value = value;
    }
    this.quad.material = material;
    gl.setRenderTarget(target);
    this.quad.render(gl);
    return target?.texture as Texture;
  }
}

function createTarget({ x, y }: Vector2, samples = 0) {
  return new WebGLRenderTarget(x, y, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    samples,
  });
}

function free(target: WebGLRenderTarget | null) {
  target?.dispose();
  return null;
}
