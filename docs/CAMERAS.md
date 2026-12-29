# Cameras, shots, and film playback

How Phase 7 works, and what it cannot do.

## Two kinds of cameras

- The **editor camera** is the free view for working. It belongs to
  `CameraRig`, and only its last position is saved.
- **Cinematic cameras** are scene objects with the type `camera` and a
  `CameraData` (`src/cinema/types.ts`). They move, group, lock, copy, and undo
  like every other object. They have no Three.js camera of their own: a runtime
  camera (`CameraPair`) gets its values from the data for each picture.

## Evaluation

`src/cinema/evaluate.ts` has pure functions of the scene and the time:

- `cameraPose(scene, id, time)` gives position, rotation, lens, and focus of one
  camera. The order is: own transform, follow, movement, look at, lean, focus.
- `filmPose(scene, time)` finds the shot at that time and blends two poses during
  a smooth transition.

No value from an earlier frame is used, so playing, jumping, and scrubbing
backwards give the same picture. Smoothing is a weighted average of past moments
of the target. `viewportRuntime.renderFrame(time, width, height)` draws one frame
of the film. It is ready for video export, but nothing uses it yet.

## Lens

- Focal length, sensor size, zoom, aspect ratio, and field of view follow the
  normal formulas (`lens.ts`). Only the focal length is stored. The field of view
  is calculated, so both always agree.
- The aspect ratio crops the sensor. A 50 mm lens on full frame shows 39.6
  degrees from left to right, also in 16:9.
- Zoom works like a crop of the sensor, so the blur grows with the picture.
- Not simulated: lens distortion, breathing, light loss, grain, shutter, and
  motion blur.

## Depth of field

The size of the blur comes from the thin lens formula with focal length, f-stop,
and focus distance, but it is painted on the finished image. This is an
approximation:

- Things outside the picture or behind other things are not known, so edges of
  near, blurry objects are not fully correct.
- Clear objects blur with what is behind them.
- `Most blur` limits the size to keep the picture clean.
- Orthographic cameras have no blur.

The setting belongs to the camera. The setting in the Render tab is only for the
editor view and for shots without a camera. A focus change between two cameras
works with a smooth transition. Focus keyframes belong to Phase 8.

## Targets

A camera can look at an object or a point, follow an object, and focus on an
object. References use IDs, so renaming and grouping are safe. When a target is
deleted, the camera keeps looking at the last place. `canTarget` refuses a target
that depends on the camera itself.

## Movements

One movement for each camera: pan, tilt, dolly, truck, pedestal, orbit, tracking,
or crane. The clock starts with the last shot that uses the camera. Without a
shot, it is the time of the film. Free paths and several movements in one shot
need the keyframes of Phase 8.

## Shots

`scene.film.shots` is an ordered list. Start times are the sum of the lengths, so
there are no gaps or overlaps. A shot shows a camera or a fixed view
(`viewpoint`). Fixed views come from older projects and River Run. They keep
their old look: 44 degrees, filling the view. "Make cameras" turns them into
cameras.

A smooth transition moves one camera to the next in 3D space. It is not a
dissolve between two pictures. If one camera is orthographic and the other is
not, the film cuts.

Deleting a camera that shots use asks what they should show instead.

## Shot presets

`shotPresets.ts` calculates 14 camera positions from the size and direction of
the selected objects. It is geometry, not AI. It assumes that a character looks
along its positive Z axis and does not check for walls or other things in the
way.

## Rendering

- The view, preview, small pictures, and PNG use the same `SceneRenderer`.
- In the camera view, the canvas itself has the shape of the camera. Picking,
  gizmos, and effects need no special cases.
- The preview and small pictures are drawn into a corner of the main canvas and
  then copied. There is no second WebGL context.
- The preview runs with up to 24 pictures per second (12 with expensive
  effects). Small pictures wait until the scene rests.
- Guides are HTML on top of the canvas, and helpers are hidden for each export.

## Project format

Schema version 5 adds `camera` to objects, `scene.film`, the export settings, and
`camera.cameraId`. The step from version 4 moves the shots from
`timeline.shots`. A missing camera becomes the fixed view of the shot, and
damaged camera data becomes a normal camera, both with a message.
