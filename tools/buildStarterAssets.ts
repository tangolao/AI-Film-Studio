import { writeFileSync } from "node:fs";
import type { AnimationClip, Object3D } from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { readModelFile, writeGlb } from "../src/assets/gltfFile";
import { starterAuthor, starterLicense } from "../src/assets/starter/catalog";
import { buildCat } from "./starter/cat";
import * as objects from "./starter/objects";
import { buildPerson } from "./starter/person";

/*
 * Makes the starter models in public/models/starter. Every shape and movement
 * comes from the code in this folder. Run it with: npm run starter
 */

// The exporter is made for browsers and needs this class.
class NodeFileReader {
  result: ArrayBuffer | string | null = null;
  onloadend: (() => void) | null = null;

  readAsArrayBuffer(blob: Blob) {
    void blob.arrayBuffer().then((data) => {
      this.result = data;
      this.onloadend?.();
    });
  }

  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((data) => {
      const content = Buffer.from(data).toString("base64");
      this.result = `data:${blob.type};base64,${content}`;
      this.onloadend?.();
    });
  }
}
Object.assign(globalThis, { FileReader: NodeFileReader });

const models: Record<
  string,
  () => Object3D | { scene: Object3D; clips: AnimationClip[] }
> = {
  // The first versions, cat.glb and person.glb, had one material for the whole
  // body. They stay in the folder, because projects can use them.
  "cat-parts": buildCat,
  "person-parts": buildPerson,
  chair: objects.buildChair,
  table: objects.buildTable,
  sofa: objects.buildSofa,
  bookshelf: objects.buildBookshelf,
  lamp: objects.buildLamp,
  tree: objects.buildTree,
  pine: objects.buildPine,
  "living-room": objects.buildLivingRoom,
  garden: objects.buildGarden,
};

for (const [name, build] of Object.entries(models)) {
  const model = build();
  const { scene, clips } = "clips" in model ? model : { scene: model, clips: [] };
  const data = (await new GLTFExporter().parseAsync(scene, {
    binary: true,
    animations: clips,
    onlyVisible: false,
  })) as ArrayBuffer;

  const { json, binary } = readModelFile(data);
  json.asset = {
    version: "2.0",
    extras: { author: starterAuthor, license: starterLicense },
  };
  const file = new URL(`../public/models/starter/${name}.glb`, import.meta.url);
  const output = writeGlb(json, binary);
  writeFileSync(file, output);
  console.log(`${name}.glb  ${Math.round(output.length / 1024)} KB`);
}
