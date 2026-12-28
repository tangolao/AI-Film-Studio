# AI Film Studio roadmap

Last updated: 2026-12-28

Status: `[x]` done, `[~]` partly done, `[ ]` not started.

## Phase 1: Project foundation

- [x] Review the architecture and existing features
- [x] Fix the GSAP intro (its target class names were missing)
- [x] Fix "Reset camera" after panning
- [ ] Add automated tests

## Phase 2: Professional studio interface (in progress)

- [x] Resizable panels (mouse, touch, pen, and keyboard)
- [x] Collapsible panels
- [x] Persistent workspace layout
- [x] GSAP intro and panel animations
- [~] Professional toolbar (layout controls and PNG export only)
- [~] Keyboard shortcuts (W, E, R, and Escape only)
- [~] Responsive interface (stacked layout at 760px and below)
- [ ] Context menus
- [ ] Dark and light themes (components still use fixed colors)

## Phase 3: 3D scene editor

- [~] Transform controls (one built-in object)
- [~] Lighting (sunlight intensity only, no real shadows)
- [ ] Object hierarchy and scene data model
- [ ] Create, delete, duplicate, hide, and lock objects
- [ ] Multiple selection
- [ ] Material editor
- [ ] Asset library with GLB and GLTF import
- [ ] Environment management

## Phase 4: Cinematic camera system

- [~] Camera presets and transitions (three fixed shots)
- [ ] Multiple cameras, paths, keyframes, and preview
- [ ] Depth of field and cinematic effects

## Phase 5: Animation and timeline

- [~] Playback controls (one 15-second sequence)
- [ ] Tracks, keyframes, curves, blending, and zoom
- [ ] Undo and redo

## Phase 6: Character studio

- [ ] Character import, animation, expressions, dialogue, and lip sync

## Phase 7: AI integration

- [ ] Not started. Paid services need approval first.

## Phase 8: Rendering and export

- [~] Image export (PNG at viewport size)
- [ ] Video export, resolution, FPS, progress, and audio

## Architecture notes

- **Separate layout store.** `useLayoutStore` saves panel sizes and collapsed
  flags to local storage under `ai-film-studio:workspace`. Scene and playback
  state stay in `useStudioStore` and are not saved. Saved values are checked
  when they load.
- **CSS variables for the grid.** `useResizablePanels` writes panel sizes to
  CSS variables. Dragging does not render React on every frame. The store is
  updated once, when the drag ends.
- **Saved size and fitted size.** `fitSizes` shrinks panels in a small window
  without changing the saved sizes.
- **Collapsed panels stay mounted.** The inspector owns the W, E, and R
  shortcuts, so it must not unmount. Collapsed panels use `inert`, which
  removes them from keyboard and screen reader navigation.
