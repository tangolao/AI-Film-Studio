import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
// Vite puts these files into the build, so nothing comes from another server.
import js from "three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url";
import wasm from "three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url";

let loader: DRACOLoader | null = null;

export function getDracoLoader() {
  loader ??= new DRACOLoader().setDecoderPath({ js, wasm }).setWorkerLimit(2);
  return loader;
}
