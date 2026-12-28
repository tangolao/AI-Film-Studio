# AI Film Studio roadmap

Last updated: 2026-12-29

Status: `[x]` done, `[~]` partly done, `[ ]` not started.

## Phase 1: Project foundation

- [x] Review the architecture and existing features
- [x] Fix the GSAP intro (its target class names were missing)
- [x] Fix "Reset camera" after panning
- [ ] Add automated tests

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

## Phase 3: Scene architecture and object management (done, waiting for approval)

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

## Phase 4: Asset library and 3D model import

- [ ] Asset library
- [ ] GLB and GLTF import

## Phase 5: Cinematic camera system

- [~] Camera presets and transitions (three fixed shots and five orthographic
  editing views)
- [ ] Multiple cameras, paths, keyframes, and preview
- [ ] Depth of field and cinematic effects

## Phase 6: Animation and timeline

- [~] Playback controls (one fixed 15-second sequence, no editing)
- [ ] Tracks, keyframes, curves, blending, and zoom
- [ ] Undo and redo

## Phase 7: Character studio

- [ ] Character import, animation, expressions, dialogue, and lip sync

## Phase 8: AI integration

- [ ] Not started. Paid services need approval first.

## Phase 9: Rendering and export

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
  scene and keeps the old one unchanged, so undo can store earlier scenes.
  `src/scene/actions.ts` adds locks, selection, and messages. Components and
  commands use the actions, not the store directly.
- **Four kinds of state.** `useSceneStore` (what is in the scene),
  `useEditorStore` (selection, tools, and view), `usePlaybackStore` (time), and
  `useLayoutStore` (panels). Only the scene store belongs in a project file.
- **Motion is separate from transforms.** The hover motion is a layer between an
  object and its parent (`src/scene/motion.ts`). Keyframes can use the same place.
- **The river is not a scene object.** The scenery, light, and fog are in
  `components/viewport/environment`. The scene only saves the settings.
- **One place for clicks.** `useViewportPointer` finds the object under the
  pointer. It skips hidden objects and ignores camera and gizmo drags.

## Known limits

- The scene is not saved. It returns to River Run after a page reload.
- There is no undo yet.
- An object that leaves a group with uneven scale and rotation can change its
  shape a little, because position, rotation, and scale cannot store a skew.
