# AI Film Studio

A 3D film studio that runs in the browser. Build a scene, light it, place
cameras with real lens settings, and cut the shots into a film on a timeline.

Built with React, TypeScript, and Three.js. There is no backend: projects and
imported files stay in the browser.

![The studio with a living room scene, two characters, six cameras, and a timeline with seven shots](docs/images/studio.png)

> **Status:** in active development. Scene building, materials, lighting, and
> cameras work today. Keyframes, video export, and the AI features are planned.
> See the [roadmap](docs/ROADMAP.md).

## Features

**Scene editing**

- Outliner with groups, search, locking, and drag and drop
- Move, rotate, and scale tools in local or world space, with snapping
- Undo and redo for all scene edits, with a history panel
- GLB and GLTF import with checks, previews, and animation clips

**Cameras and film**

- Focal length, sensor size, aspect ratio, f-stop, and depth of field
- 14 shot presets, plus look at, follow, and focus targets
- Camera movements such as pan, dolly, orbit, and crane
- Hard cuts and smooth camera flights between shots

**Timeline and animation**

- Tracks for animations, movements, visibility, lights, and the world
- Characters that walk from A to B while a camera follows them
- Blends between animations, frame-accurate editing, snapping, and markers

**Lighting and materials**

- Six light types, 12 lighting presets, and shadows
- Sky, sun, fog, time of day, and HDR or EXR images
- Standard, physical, toon, and unlit materials, with 22 starter materials
- Bloom, ambient occlusion, color grading, and vignette

**Projects**

- Autosave to IndexedDB, with backups and recovery of damaged data
- Versioned project format with migrations
- Portable project packages that include all models and textures
- PNG export up to 8192 pixels

| Lighting and time of day | Cinematic cameras |
| --- | --- |
| ![Garden at golden hour with the time of day controls](docs/images/lighting.png) | ![Portrait with an 85 mm lens and a blurred background](docs/images/camera.png) |

![Living room with the material settings of the sofa](docs/images/materials.png)

## Engineering highlights

- **The film is a function of time.** The camera for any moment is calculated
  from the scene and the time only. Playing, jumping, and scrubbing backwards
  give the same picture, which prepares the studio for video export.
- **Scene data is plain JSON.** Three.js objects are created from the data and
  never saved. This keeps undo, saving, and migrations simple.
- **One renderer.** The 3D view, the camera preview, and the exported PNG use the
  same drawing code.
- **Careful saving.** Damaged data is kept and repaired where possible, and
  changes from another tab are never overwritten silently.
- **Generated starter assets.** The code in [`tools/`](tools) makes the starter
  models and textures. No files from other authors are used.

The [architecture notes](docs/ROADMAP.md#architecture-notes) explain these
decisions. [Cameras](docs/CAMERAS.md) and [lighting](docs/LIGHTING.md) have their
own pages, including what they cannot do.

## Tech stack

| Area | Tools |
| --- | --- |
| Interface | React 19, TypeScript, CSS variables, GSAP |
| 3D | Three.js, React Three Fiber, Drei, own GLSL effects |
| State | Zustand |
| Storage | IndexedDB |
| Tooling | Vite, Oxlint, Node test runner |

## Run it locally

You need Node.js 22.18 or newer and a browser with WebGL 2.

```bash
git clone https://github.com/tangolao/AI-Film-Studio.git
cd AI-Film-Studio
npm install
npm run dev
```

Then open the address that Vite shows. To see a finished example, press
<kbd>Shift</kbd> + <kbd>N</kbd> and choose **Two character conversation**.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm test` | Runs the automated tests |
| `npm run lint` | Checks the code with Oxlint |
| `npm run build` | Checks the types and builds the app |
| `npm run starter` | Makes the starter models and textures again |

## Project structure

```text
src/
  scene/        Scene data and pure functions that change it
  history/      Undo and redo
  cinema/       Cameras, lenses, shots, and film evaluation
  sequence/     Timeline data, editing, and evaluation
  lighting/     Lights, sky, and time of day
  materials/    Materials and textures
  rendering/    Renderer and image effects
  assets/       Model import and the asset library
  project/      Saving, migrations, and packages
  components/   React interface
tests/          Automated tests
tools/          Generators for the starter models and textures
docs/           Roadmap and technical notes
```

## License

Copyright © 2026 Thanongsak Laoketkich. All rights reserved.

The code is public so that you can read it. Please ask before you use it in your
own work. Third-party packages keep their own licenses. See
[asset licenses](docs/ASSET_LICENSES.md) for the models and textures.
