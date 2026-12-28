# AI Film Studio roadmap

Last updated: 2026-12-28

Status: `[x]` done, `[~]` partly done, `[ ]` not started.

## Phase 1: Project foundation

- [x] Review the architecture and existing features
- [x] Fix the GSAP intro (its target class names were missing)
- [x] Fix "Reset camera" after panning
- [ ] Add automated tests

## Phase 2: Professional studio interface (done, waiting for approval)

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

- [~] Playback controls (one fixed 15-second sequence, no editing)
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
- **Collapsed panels use `inert`.** This removes them from keyboard and
  screen reader navigation while they keep their state.
- **One command list.** `src/commands/commands.ts` describes every action: its
  label, icon, shortcut, and state. The toolbar, tooltips, menus, shortcuts, and
  the shortcuts dialog read this list. Add new actions there first.
- **Theme before first paint.** A small script in `index.html` reads the saved
  theme, so the page does not flash. Keep it in sync with `useThemeStore`.
- **The theme never changes the scene.** Themes only change CSS variables. Scene
  colors and lights stay in `Viewport.tsx`. Controls on top of the 3D view use
  the `--overlay-*` tokens, which are the same in every theme.
- **Fullscreen works in two steps.** The viewport first fills the window with
  CSS, then asks the browser for real fullscreen. It still works if the browser
  refuses.
- **Popups use the browser top layer.** Menus, tooltips, and messages use the
  Popover API, and the shortcuts window uses `<dialog>`.
