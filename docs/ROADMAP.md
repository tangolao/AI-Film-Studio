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

## Phase 4: Asset library and 3D model import (done, waiting for approval)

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

Shown as not available yet: materials, textures, and animations as own assets.
Not tested with real files: Draco and Meshopt compression. KTX2 textures are
not supported.

## Phase 5: Material and texture editor

- [~] Color, roughness, and metalness of simple shapes
- [ ] Materials of imported models, textures, and a material library

## Phase 6: Cinematic camera system

- [~] Camera presets and transitions (three fixed shots and five orthographic
  editing views)
- [ ] Multiple cameras, paths, keyframes, and preview
- [ ] Depth of field and cinematic effects

## Phase 7: Animation and timeline

- [~] Playback controls (one fixed 15-second sequence, no editing)
- [~] One clip for each model, with speed and repeat
- [ ] Tracks, keyframes, curves, blending, and zoom
- [ ] Edit shots and add timeline changes to the history

## Phase 8: Character studio

- [~] Bones, clips, and face shapes are found during import and kept
- [ ] Poses, expressions, dialogue, and lip sync

## Phase 9: AI integration

- [ ] Not started. Paid services need approval first.

## Phase 10: Rendering and export

- [~] Image export (PNG at viewport size)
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
  materials but have their own bones. Phase 5 must copy a material before it
  changes it for one object.
- **Clips are a function of time.** `ModelInstance` sets the clip to the time of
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
- **The river is not a scene object.** The scenery, light, and fog are in
  `components/viewport/environment`. The scene only saves the settings.
- **One place for clicks.** `useViewportPointer` finds the object under the
  pointer. It skips hidden objects and ignores camera and gizmo drags.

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
- An object that leaves a group with uneven scale and rotation can change its
  shape a little, because position, rotation, and scale cannot store a skew.
