import {
  ACESFilmicToneMapping,
  CapsuleGeometry,
  CircleGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  SphereGeometry,
  type BufferGeometry,
  type Light,
  type Material,
  type Scene,
  type WebGLRenderer,
} from "three";
import { AssetFileError } from "../assets/storage";
import { findHdriHash } from "../assets/hdriFiles";
import { useAssets } from "../store/useAssetStore";
import {
  applyLight,
  canShadow,
  createLightTarget,
  createThreeLight,
  setShadowResolution,
} from "./runtime";
import type { LightingSetup } from "./types";
import { World } from "./world";

const SHADOW_SIZE = 1024;

/** Marks an HDR file that cannot be used, so the library shows it. */
export function reportHdriError(hash: string, error: unknown) {
  const reason = error instanceof AssetFileError ? error.reason : "damaged";
  useAssets.getState().setProblem(hash, reason);
}

/**
 * A small stage with a matte ball, a metal ball, a glass ball, and a cartoon
 * character. It shows a lighting without touching the open project.
 */
export class LightingStage {
  private group = new Group();
  private lights: Light[] = [];
  private geometries: BufferGeometry[] = [];
  private materials: Material[] = [];
  private world: World;
  private gl: WebGLRenderer;
  private scene: Scene;

  constructor(gl: WebGLRenderer, scene: Scene, onChange: () => void) {
    this.gl = gl;
    this.scene = scene;
    this.world = new World(gl, scene, {
      findHash: findHdriHash,
      onError: reportHdriError,
      onChange,
    });
    this.group.add(this.world.group);
    this.addObjects();
    scene.add(this.group);
  }

  show({ lights, world, exposure }: LightingSetup) {
    this.removeLights();
    this.world.update(world, { hasFog: true, isTransparent: false });
    setShadowResolution(this.world.sun, world.sun.shadow, SHADOW_SIZE);
    for (const { light: settings, transform } of lights) {
      const light = createThreeLight(settings.type);
      const target = createLightTarget(light);
      const holder = new Group();
      holder.position.set(...transform.position);
      holder.rotation.set(...transform.rotation);
      holder.add(light);
      if (target) holder.add(target);
      applyLight(light, settings);
      if (canShadow(light)) {
        setShadowResolution(light, settings.shadow, SHADOW_SIZE);
      }
      this.group.add(holder);
      this.lights.push(light);
    }
    this.gl.shadowMap.enabled = true;
    this.gl.toneMapping = ACESFilmicToneMapping;
    this.gl.toneMappingExposure = exposure;
  }

  dispose() {
    this.removeLights();
    this.world.dispose();
    this.geometries.forEach((geometry) => geometry.dispose());
    this.materials.forEach((material) => material.dispose());
    this.scene.remove(this.group);
  }

  private removeLights() {
    for (const light of this.lights) {
      light.parent?.removeFromParent();
      light.dispose();
    }
    this.lights = [];
  }

  private add(
    geometry: BufferGeometry,
    material: Material,
    place: [number, number, number],
    scale: [number, number, number] = [1, 1, 1],
  ) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...place);
    mesh.scale.set(...scale);
    mesh.castShadow = !(material instanceof MeshPhysicalMaterial);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.geometries.push(geometry);
    this.materials.push(material);
    return mesh;
  }

  private addObjects() {
    const ball = new SphereGeometry(0.42, 48, 32);
    const floor = this.add(
      new CircleGeometry(9, 64).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({ color: "#a9a39a", roughness: 0.85 }),
      [0, 0, 0],
    );
    floor.castShadow = false;

    this.add(
      ball,
      new MeshStandardMaterial({ color: "#d9d4cc", roughness: 0.7 }),
      [-1.55, 0.42, 0.3],
    );
    this.add(
      ball,
      new MeshStandardMaterial({
        color: "#e6e8ea",
        metalness: 1,
        roughness: 0.08,
      }),
      [-0.75, 0.42, 0.85],
    );
    this.add(
      ball,
      new MeshPhysicalMaterial({
        color: "#ffffff",
        roughness: 0.03,
        transmission: 1,
        thickness: 0.6,
        ior: 1.45,
      }),
      [1.15, 0.42, 0.75],
    );

    const skin = new MeshToonMaterial({ color: "#f0b48c" });
    const shirt = new MeshToonMaterial({ color: "#3f8fbf" });
    const hair = new MeshToonMaterial({ color: "#5a3526" });
    const eye = new MeshToonMaterial({ color: "#1d1a1a" });
    this.add(new CapsuleGeometry(0.25, 0.5, 8, 24), shirt, [0.2, 0.52, -0.2]);
    this.add(new SphereGeometry(0.34, 40, 28), skin, [0.2, 1.32, -0.2]);
    this.add(
      new IcosahedronGeometry(0.36, 3),
      hair,
      [0.2, 1.42, -0.27],
      [1.02, 0.9, 0.98],
    );
    for (const x of [0.09, 0.31]) {
      this.add(new SphereGeometry(0.04, 16, 12), eye, [x, 1.3, 0.13]);
    }
  }
}
