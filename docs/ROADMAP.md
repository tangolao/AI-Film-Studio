# AI Film Studio roadmap

Last updated: 2026-12-29

Status: `[x]` done, `[~]` partly done, `[ ]` not started.

## Phase 1: Project foundation

- [x] Review the architecture and existing features
- [x] Fix the GSAP intro (its target class names were missing)
- [x] Fix "Reset camera" after panning
- [x] Add automated tests (`npm test`, added in phase 3.5)

## Phase 2: Professional studio interface (done)

- [x] Resizable panels (mouse, touch, pen, and keyboard)
- [x] Collapsible panels
- [x] Persistent workspace layout
- [x] Dark, light, and system themes with a saved preference
- [x] Design tokens for all interface colors
- [x] Toolbar with Lucide icons
- [x] Tooltips with shortcut keys
- [x] Context menus for the viewport, shots, timeline, and side panels
- [x] Fullscreen viewport with its own controls
- [x] Keyboard shortcuts and a shortcuts dialog
- [x] Timeline with a ruler, shot clips, a playhead, and step buttons
- [x] Responsive layout for desktop, tablet, and phone
- [x] Hover, active, disabled, and focus states
- [x] GSAP intro, panel, menu, and dialog animations

## Phase 3: Scene architecture and object management (done)

- [x] Scene data model that can be saved as JSON
- [x] Separate stores for scene, editor, playback, and workspace
- [x] Scene outliner with search, rename, groups, and drag and drop
- [x] Create, duplicate, delete, hide, and lock objects
- [x] Parent and unparent objects without moving them in the world
- [x] Multiple selection
- [x] Select, move, rotate, and scale tools in local or world space
- [x] Snapping in steps or to the world grid
- [x] Inspector with number fields and basic materials
- [x] Selection marks, grid, world axes, focus, and orthographic views
- [x] Skimmer moved into the scene model

Not part of this phase: textures, real shadows, and more environments.

## Phase 3.5: Project persistence and history (done)

- [x] Undo and redo for all scene edits, with a history panel and a step limit
- [x] One undo step for each gizmo, slider, or number drag
- [x] Versioned project format with validation and migration support
- [x] New, open, save, save as, rename, duplicate, delete, and recent projects
- [x] Empty scene and River Run templates
- [x] Autosave to IndexedDB with backups and recovery of damaged data
- [x] Protection against changes from another tab
- [x] JSON import and export
- [x] File and Edit menus
- [x] Tests for the scene, history, project format, and saving

## Phase 4: Asset library and 3D model import (done)

- [x] Asset records with details, tags, license, and facts about the model
- [x] Import GLB and GLTF files, also with separate textures and data files
- [x] Import from the file window, from dropped files, and from dropped folders
- [x] Progress, checks, and clear errors for each file
- [x] Library with grid and list, search, filters, sorting, and pictures
- [x] Preview studio with clips, lights, size, and model details
- [x] Place models with the Add button or by dragging them into the 3D view
- [x] Several objects can use one model and play different clips
- [x] Clips follow the timeline
- [x] Files in IndexedDB, stored once, with protection against deletion
- [x] Find and connect missing or damaged files again
- [x] Project packages (`.aifilm`) with all model files
- [x] Starter models made by the code in `tools/starter`
- [x] Tests for assets, packages, and models in the scene

Shown as not available yet: animations as own assets.
Not tested with real files: Draco and Meshopt compression. KTX2 textures are
not supported.

## Phase 5: Material and texture editor (done)

- [x] Own materials for objects, material slots, and single meshes
- [x] Original materials of models stay, and can always come back
- [x] Shared materials when the user asks for them, and "make unique"
- [x] Standard, physical, toon, and unlit materials with a warning before a
  change hides something
- [x] Material tab with reset, copy, paste, share, and save to the library
- [x] PNG, JPEG, and WebP textures with position, repeat, rotation, and filter
- [x] Texture and material library with 22 starter materials
- [x] Material preview with shapes, lights, and backgrounds
- [x] Toon shading with bands, shadow brightness, flat shading, and an own
  gradient image
- [x] Cat and person with a material for each color
- [x] Project version 3, and packages with textures
- [x] Tests for materials, textures, migration, and packages

Decided against for now: outlines. See the architecture notes.
Not part of this phase: UV editing, hair, light inside skin, cloth, and fluids.

## Phase 6: Lighting and environment studio (done)

- [x] Six light types as scene objects, with icons, cones, and targets
- [x] Light inspector with color temperature, exact numbers, and resets
- [x] Real shadows for directional, point, and spot lights and the sun
- [x] Reflections and light from the sky, drawn rooms, or an HDR or EXR file
- [x] World tab: background, sky, sun, ambient light, fog, and time of day
- [x] Ten time of day presets with a blend between the hours
- [x] Twelve lighting presets made of normal lights, with a separate preview
- [x] Save a lighting in the library and use it in other scenes
- [x] Render tab: tone mapping, exposure, shadow quality, PNG size, clear
  background, and four preview qualities
- [x] Image effects: color, grading, bloom, vignette, ambient occlusion, and
  depth of field, also in the PNG
- [x] Five ready scenes: two living rooms, a character studio, and two gardens
- [x] Schema version 4 with migration, and HDR images in project packages

Details and limits are in [LIGHTING.md](LIGHTING.md).
Not part of this phase: light keyframes, rain, volumetric light, and reflections
between objects.

## Phase 7: Cinematic camera system (done)

- [x] Perspective and orthographic cameras as scene objects
- [x] Camera inspector with lens, sensor, aspect ratio, focus, and blur
- [x] Lens, sensor, and aspect presets
- [x] Camera icons, view frames, direction lines, and focus marks
- [x] Look through a camera, lock it to the view, and align both ways
- [x] Live preview window and fullscreen film
- [x] Composition guides that are never in the PNG
- [x] Fourteen shot presets for one or more subjects
- [x] Look at, follow, and focus on objects, with smoothing
- [x] Eleven camera movements that follow the timeline
- [x] Cameras and shots panels with small pictures
- [x] Hard cuts and smooth flights between cameras
- [x] Depth of field for each camera
- [x] PNG from the view, the main camera, or the shot, in any shape
- [x] Four starter films with cameras and shots
- [x] Schema version 5 with migration

Details and limits are in [CAMERAS.md](CAMERAS.md).
Not part of this phase: camera paths, keyframes, dissolves, and video export.

## Phase 8: Timeline and animation sequencer (done, waiting for approval)

- [x] Tracks for animation, motion, visibility, lights, the world, and events
- [x] Shots in the timeline, with `film.shots` as their only source
- [x] Add, move, trim, split, copy, blend, and turn off clips
- [x] Drag from the library, between tracks, and at the edges, with snapping
- [x] Groups, mute, solo, lock, markers, and a playback range
- [x] Six frame rates, timecode, five playback speeds, and any film length
- [x] Movements from A to B with paths and handles in the 3D view
- [x] Crossfades that only depend on the time
- [x] The same frame in the view, previews, and PNG, from every direction
- [x] Timeline tab in the Inspector
- [x] Four starter films with tracks and clips
- [x] Schema version 6 with migration

Details, rules, and limits are in [TIMELINE.md](TIMELINE.md).
Not part of this phase: keyframes, curves, audio, and video export.

## Phase 9: Keyframe animation and curve editor

- [ ] Keyframes for cameras, focus, lights, and objects
- [ ] Curves and curved paths

## Phase 10: Character studio

- [~] Bones, clips, and face shapes are found during import and kept
- [ ] Poses, expressions, dialogue, and lip sync

## Phase 11: AI integration

- [ ] Not started. Paid services need approval first.

## Phase 12: Rendering and export

- [~] Image export (PNG in any shape, up to 8192 pixels). Frames of the film can
  already be drawn for any time
- [ ] Video export, resolution, FPS, progress, and audio

## Architecture notes

- **Separate layout store.** `useLayoutStore` saves panel sizes and collapsed
  flags to local storage under `ai-film-studio:workspace`. Saved values are
  checked when they load.
- **CSS variables for the grid.** `useResizablePanels` writes panel sizes to
  CSS variables. Dragging does not render React on every frame. The store is
  updated once, when the drag ends.
- **Saved size and fitted size.** `fitSizes` shrinks panels in a small window
  without changing the saved sizes.
- **Collapsed panels use `inert`.** This removes them from keyboard and
  screen reader navigation while they keep their state.
- **One command list.** `src/commands/commands.ts` describes every action: its
  label, icon, shortcut, and state. The toolbar, tooltips, menus, shortcuts, and
  the shortcuts dialog read this list. Add new actions there first.
- **Theme before first paint.** A small script in `index.html` reads the saved
  theme, so the page does not flash. Keep it in sync with `useThemeStore`.
- **The theme never changes the scene.** Themes only change CSS variables. Scene
  colors and lights stay in `components/viewport`. Controls on top of the 3D view use
  the `--overlay-*` tokens, which are the same in every theme.
- **Fullscreen works in two steps.** The viewport first fills the window with
  CSS, then asks the browser for real fullscreen. It still works if the browser
  refuses.
- **Popups use the browser top layer.** Menus, tooltips, and messages use the
  Popover API, and the shortcuts window uses `<dialog>`.
- **Scene data is plain JSON.** `src/scene/types.ts` has no Three.js objects.
  Live objects are in `src/scene/runtime.ts` and are created from the data. This
  is the base for saving projects.
- **Scene changes are pure functions.** `src/scene/operations.ts` returns a new
  scene and keeps the old one unchanged. `src/scene/actions.ts` adds locks, the
  selection, and messages. Components and commands use the actions.
- **All edits go through `edit`.** `src/history/history.ts` is the only place
  that changes the scene and records a step. A step keeps the scene before and
  after. Unchanged objects are shared, so steps need little memory. The history
  lives until the page reloads or another project opens.
- **Drags are gestures.** `beginPointerGesture` joins all edits until the pointer
  goes up. Quick changes to one value, such as with arrow keys, join for one
  second.
- **Separate state.** `useSceneStore`, `useTimelineStore`, and `useProjectStore`
  belong to the project file. `useEditorStore`, `usePlaybackStore`,
  `useHistoryStore`, `useLayoutStore`, and `useUiStore` do not.
- **One project format.** `src/project/types.ts` describes the file. IndexedDB
  and JSON export use the same data. `schema.ts` checks everything that is read
  or saved. When the shape changes, increase `SCHEMA_VERSION` and add a step to
  `migrations.ts`.
- **Only the session talks to storage.** `src/project/session.ts` uses the
  `ProjectStorage` interface. `indexedDbStorage.ts` is the browser version, and
  the tests use memory.
- **Saved data is never replaced silently.** Each save has an ID. If the stored
  ID is different, another tab saved, and the user decides. The database keeps
  up to 5 older versions, at least 5 minutes apart, and always keeps damaged
  data.
- **Files stay outside the project data.** A scene object only keeps an asset ID.
  The database (`src/storage/database.ts`) has three stores for the library:
  `assets` for small records, `assetFiles` for the original files, and
  `assetThumbnails`. Files are stored under their SHA-256 hash, so equal files
  need space once.
- **A project describes its assets.** The project file has a copy of the asset
  records that its scene uses. If a file is missing, the studio still knows its
  name and size and shows a box in its place.
- **Deletion checks all users.** `deleteAsset` checks the open scene and its undo
  history. The storage then checks all saved projects and backups in the same
  transaction that deletes.
- **Models never load anything from the internet.** `prepareModel` replaces every
  address in a GLTF file with a local one before the loader sees it. The stored
  file is not changed.
- **One model in memory, many copies.** `modelCache.ts` counts the users of a
  model and frees it 15 seconds after the last one. Copies share shapes and
  materials but have their own bones.
- **Materials are changes on top of the original.** `SceneData.materials` holds
  all materials of a scene, and `SceneObject.materials` points to them for the
  whole object, a slot, or a mesh. The smallest part wins. A style with the base
  "original" only has the changed values. The original is never in the project
  and never changes.
- **Two objects share a material only on purpose.** The first change makes a
  material for that object. A duplicate gets its own copy, unless the material is
  marked as shared.
- **Library materials are copied into the scene.** A later change in the library,
  or deleting the material there, does not change a film. Textures are not
  copied, so they are protected like models.
- **Three.js materials follow the data outside of React.** `binder.ts` listens to
  the scene and updates only the materials of its object. `LiveMaterial` changes
  values in place, so a slider needs no new shader.
- **Changing the type keeps the settings.** The values that a type does not use
  stay in the data and come back with the old type.
- **Images are loaded once.** `textureCache.ts` shares one image for all
  materials, and Three.js then also uses one copy on the graphics card. Colors
  use sRGB, and all other textures are plain numbers.
- **A wrong material does not close a project.** The reader leaves it out, tells
  the user, and keeps the old data as a damaged copy.
- **No outlines yet.** This was a decision on paper, without a trial. The outline
  helper of Three.js takes over the render call and draws every mesh a second
  time, pushed outwards. Hard edges, such as on furniture, break open that way.
  A pass over the finished image fits better, and belongs to the rendering phase.
- **Clips are a function of time.** `PosePlayer` sets every clip to the time of
  the timeline and does not add up frame times. Every frame is repeatable, which
  video export needs.
- **The preview is separate.** It loads its own copy of the model in its own
  canvas and never changes the scene or the history.
- **Packages are ZIP files.** `src/project/package.ts` uses fflate, which is part
  of Three.js, so there is no new dependency. It checks paths, sizes, and the
  number of files before it unpacks, and the hash of every model afterwards.
- **Starter models are code.** `npm run starter` makes them again. See
  `docs/ASSET_LICENSES.md`.
- **Tests need no extra packages.** `npm test` uses the test runner of Node 22.18
  or newer. `tests/support/setup.mjs` lets Node load the TypeScript files.
- **Motion is separate from transforms.** The hover motion is a layer between an
  object and its parent (`src/scene/motion.ts`). Keyframes can use the same place.
- **The river is not a scene object.** The scenery is in
  `components/viewport/environment`. Its light and fog are normal world settings.
- **One place for clicks.** `useViewportPointer` finds the object under the
  pointer. It skips hidden objects and ignores camera and gizmo drags.

- **The film is a function of time.** `src/cinema/evaluate.ts` calculates the
  camera from the scene and the time only. See [CAMERAS.md](CAMERAS.md).
- **Shots are part of the scene data.** Cameras and shots point to each other, so
  one undo step can change both.
- **The timeline is part of the scene data too.** It uses whole frames, and one
  evaluator gives the places, poses, lights, and world of any time. `worldMatrix`
  includes movements, so cameras, targets, and focus follow without extra code.
  See [TIMELINE.md](TIMELINE.md).
- **Asking is not doing.** `isDisabled` and `isActive` of a command run after every
  change. They must never change a store, or the page hangs. A test checks this
  for all commands.

## Known limits

- Projects are only in this browser. Clearing the browser data deletes them.
- The history is not saved with the project.
- Playback speed is saved but is not an undo step.
- JSON export does not contain model files. Use a project package for that.
- Packages are made in memory. The limit is 1 GB, and very large projects need
  a lot of memory.
- A model can have up to 300 MB. Loading happens on the main thread, so a large
  model can stop the interface for a moment.
- Another tab can delete an asset that only the undo history of this tab needs.
  The object then shows a box until the file is connected again.
- Objects with the same model are drawn one by one. Hundreds of copies are slow.
- Lights inside a model also light the scene.
- Lighting limits are in [LIGHTING.md](LIGHTING.md), and camera limits are in
  [CAMERAS.md](CAMERAS.md). Timeline limits are in [TIMELINE.md](TIMELINE.md).
- Glass (transmission) draws the scene one more time.
- Without texture coordinates (UV), an image shows as one flat color. The starter
  furniture and environments have none.
- Materials belong to numbered parts of a model. After a model is replaced by a
  different file, a material can be on another part.
- The Skimmer keeps its fixed materials.
- An object that leaves a group with uneven scale and rotation can change its
  shape a little, because position, rotation, and scale cannot store a skew.
