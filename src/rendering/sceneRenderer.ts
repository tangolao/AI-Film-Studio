import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  CineonToneMapping,
  Color,
  DoubleSide,
  LinearToneMapping,
  MeshBasicMaterial,
  NeutralToneMapping,
  NoToneMapping,
  PCFShadowMap,
  ReinhardToneMapping,
  Vector2,
  type Camera,
  type Object3D,
  type Scene,
  type ToneMapping,
  type WebGLRenderer,
} from "three";
import { setShadowResolution, shadowLights } from "../lighting/runtime";
import { shadowResolution } from "../lighting/shadows";
import { refreshShadows, takeShadowUpdate } from "../lighting/shadowUpdates";
import type { World } from "../lighting/world";
import type { SceneData } from "../scene/types";
import { hasEffects, ImageEffects, type FocusBlur } from "./imageEffects";
import { exportProfile, type QualityProfile } from "./settings";
import type { ToneMappingName } from "./types";

const toneMappingIds: Record<ToneMappingName, ToneMapping> = {
  aces: ACESFilmicToneMapping,
  agx: AgXToneMapping,
  neutral: NeutralToneMapping,
  cineon: CineonToneMapping,
  reinhard: ReinhardToneMapping,
  linear: LinearToneMapping,
  none: NoToneMapping,
};

/**
 * Three.js mixes fog after the tone mapping, but the effects need it before.
 * Scenes with fog always use the second way, so an effect cannot change how the
 * fog looks. River Run keeps its original look until it gets an effect.
 */
function needsEffects(
  { render, environment }: SceneData,
  profile: QualityProfile,
  hasFog: boolean,
  blur: FocusBlur | null,
) {
  const { fog, preset } = environment;
  return (
    hasEffects(render.effects, profile.heavyEffects, blur) ||
    (hasFog && fog.mode !== "none" && preset !== "river")
  );
}

type Parts = {
  gl: WebGLRenderer;
  scene: Scene;
  /** Everything that belongs in the final image. */
  content: Object3D;
  /** The grid, icons, and marks for editing. */
  helpers: Object3D;
  world: World;
};

type View = {
  camera: Camera;
  data: SceneData;
  isPerspective: boolean;
  blur: FocusBlur | null;
};

/** Draws the 3D view and the exported images with the settings of a project. */
export class SceneRenderer {
  private effects = new ImageEffects();
  /** Small images for the preview. They only exist while it is open. */
  private smallEffects: ImageEffects | null = null;
  /** Writes only the depth, so the helpers can go behind objects. */
  private depthOnly = new MeshBasicMaterial({
    colorWrite: false,
    side: DoubleSide,
  });
  private worldKey: unknown[] = [];
  private parts: Parts;

  constructor(parts: Parts) {
    this.parts = parts;
    parts.gl.shadowMap.type = PCFShadowMap;
    parts.gl.shadowMap.autoUpdate = false;
    parts.gl.info.autoReset = false;
  }

  /** Draws the 3D view of the editor. */
  render(view: View, profile: QualityProfile) {
    this.parts.gl.info.reset();
    this.draw(view, profile, { withHelpers: true, isTransparent: false });
  }

  /**
   * Draws a small picture, such as the camera preview, and copies it to another
   * canvas. It uses a corner of the 3D view, which must be drawn again after.
   */
  renderSmall(
    view: View,
    profile: QualityProfile,
    target: HTMLCanvasElement,
    /** The scene shows another moment, so its shadows are different too. */
    hasNewShadows = false,
  ) {
    const { gl } = this.parts;
    const buffer = gl.getDrawingBufferSize(new Vector2());
    const fit = Math.min(1, buffer.x / target.width, buffer.y / target.height);
    const size = new Vector2(target.width, target.height)
      .multiplyScalar(fit)
      .floor();
    const pen = target.getContext("2d");
    if (!pen || size.x < 2 || size.y < 2) return;

    const ratio = gl.getPixelRatio();
    const area = [0, 0, size.x / ratio, size.y / ratio] as const;
    gl.setViewport(...area);
    gl.setScissor(...area);
    gl.setScissorTest(true);
    if (hasNewShadows) gl.shadowMap.needsUpdate = true;
    this.draw(view, profile, { withHelpers: false, isTransparent: false, size });
    pen.clearRect(0, 0, target.width, target.height);
    pen.drawImage(
      gl.domElement,
      ...([0, buffer.y - size.y, size.x, size.y] as const),
      ...([0, 0, target.width, target.height] as const),
    );
    gl.setScissorTest(false);
    const full = gl.getSize(new Vector2());
    gl.setViewport(0, 0, full.x, full.y);
  }

  /** Gives back the memory of the preview. */
  freeSmall() {
    this.smallEffects?.dispose();
    this.smallEffects = null;
  }

  /** Draws the final image in full quality and returns it as a PNG. */
  capture(view: View, width: number, height: number): string {
    const { gl } = this.parts;
    const ratio = gl.getPixelRatio();
    const size = gl.getSize(new Vector2());
    try {
      gl.setPixelRatio(1);
      gl.setSize(width, height, false);
      const context = gl.getContext();
      if (
        context.drawingBufferWidth !== width ||
        context.drawingBufferHeight !== height
      ) {
        throw new Error("The graphics card cannot make an image of this size.");
      }
      this.draw(view, exportProfile, {
        withHelpers: false,
        isTransparent: view.data.render.transparent,
      });
      return gl.domElement.toDataURL("image/png");
    } finally {
      // The next frame of the 3D view brings back the preview quality.
      gl.setPixelRatio(ratio);
      gl.setSize(size.x, size.y, false);
      this.worldKey = [];
      refreshShadows();
    }
  }

  /** Reads the world settings again, for example after a file appeared. */
  refreshWorld() {
    this.worldKey = [];
  }

  dispose() {
    this.effects.dispose();
    this.freeSmall();
    this.depthOnly.dispose();
    this.parts.gl.info.autoReset = true;
  }

  private draw(
    { camera, data, isPerspective, blur }: View,
    profile: QualityProfile,
    options: {
      withHelpers: boolean;
      isTransparent: boolean;
      /** Draws into a corner of the canvas instead of all of it. */
      size?: Vector2;
    },
  ) {
    const { gl, scene, content, helpers, world } = this.parts;
    const { render, environment } = data;
    const { isTransparent } = options;

    gl.toneMapping = toneMappingIds[render.toneMapping];
    gl.toneMappingExposure = render.exposure;

    const worldKey = [environment, isPerspective, isTransparent];
    if (worldKey.some((value, index) => value !== this.worldKey[index])) {
      this.worldKey = worldKey;
      world.update(environment, { hasFog: isPerspective, isTransparent });
    }
    if (options.size) scene.updateMatrixWorld();
    else this.updateShadows(data, profile);
    const effects = options.size
      ? (this.smallEffects ??= new ImageEffects())
      : this.effects;

    helpers.visible = options.withHelpers;
    if (!needsEffects(data, profile, isPerspective, blur)) {
      effects.free();
      gl.setRenderTarget(null);
      gl.render(scene, camera);
    } else {
      this.drawWithEffects(
        effects,
        camera,
        data,
        profile,
        blur,
        options.size ?? gl.getDrawingBufferSize(new Vector2()),
      );
      if (options.withHelpers) this.drawHelpers(camera);
    }
    content.visible = true;
    helpers.visible = true;
  }

  private updateShadows(data: SceneData, profile: QualityProfile) {
    const { gl, world } = this.parts;
    const { sun } = data.environment;
    const limit = Math.min(profile.shadowSize, gl.capabilities.maxTextureSize);
    let hasNewMaps = false;
    for (const [light, shadow] of [
      ...shadowLights(),
      [world.sun, sun.shadow] as const,
    ]) {
      const resolution = shadowResolution(shadow, data.render, limit);
      hasNewMaps = setShadowResolution(light, shadow, resolution) || hasNewMaps;
    }
    if (takeShadowUpdate() || hasNewMaps) gl.shadowMap.needsUpdate = true;
  }

  private drawWithEffects(
    effects: ImageEffects,
    camera: Camera,
    data: SceneData,
    profile: QualityProfile,
    blur: FocusBlur | null,
    size: Vector2,
  ) {
    const { gl, scene, helpers } = this.parts;
    const { background } = scene;
    // A plain color must stay exact, so it goes behind the image at the end.
    const isPlain = background instanceof Color;
    helpers.visible = false;
    if (isPlain) scene.background = null;
    effects.render(gl, scene, camera, {
      settings: data.render,
      samples: profile.samples,
      withHeavy: profile.heavyEffects,
      background: isPlain ? background : null,
      blur,
      size,
    });
    scene.background = background;
  }

  /** The effects must not change the helpers, so they come after. */
  private drawHelpers(camera: Camera) {
    const { gl, scene, content, helpers } = this.parts;
    const { background } = scene;
    const { autoClear } = gl;
    gl.autoClear = false;
    scene.background = null;
    gl.setRenderTarget(null);
    gl.clearDepth();

    scene.overrideMaterial = this.depthOnly;
    gl.render(scene, camera);
    scene.overrideMaterial = null;

    content.visible = false;
    helpers.visible = true;
    gl.render(scene, camera);

    scene.background = background;
    gl.autoClear = autoClear;
  }
}
