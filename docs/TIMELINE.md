# Timeline and sequencer

The timeline puts animations, movements, visibility, lights, and the world on
tracks. Together with the shots, it decides what the film shows at every frame.

## Data

`SceneData.sequence` holds everything (schema version 6, `src/sequence/types.ts`).
It is plain JSON and part of the scene, so one undo step can change an object and
its tracks.

- `fps`, `duration` (`null` follows the shots), and `range` for playback
- `tracks`, from top to bottom, with a kind, an object, flags, a group, and clips
- `groups` and `markers`

| Track | Changes | Clips |
| --- | --- | --- |
| Animation | Bones of a model | Instances of clips from model files |
| Motion | Place and rotation of any object | From one pose to another |
| Visibility | An object with its children | Visible or hidden |
| Light | One light | On or off, intensity, color |
| Environment | The world | Exposure, fog density |
| Events | Nothing | Notes with a length |

**Shots are not copied.** `scene.film.shots` is still the only source of the cuts.
The first row of the timeline shows and edits these shots. They always touch each
other, so gaps and overlaps cannot exist. A shot whose camera was deleted uses its
saved fixed view. When the film is longer than its shots, the last one holds.

**Playback is not data.** Time, zoom, selection, and closed rows are in stores.
Speed and loop are saved with the project but are not undo steps.

## Time

All positions are whole frames. `src/sequence/time.ts` converts them.

- Frame rates: 24, 25, 30, 48, 50, and 60. New projects use 30.
- A clip covers the frames from `start` up to, but without, `start + length`.
- Timecode is `HH:MM:SS:FF`.
- **A new frame rate keeps the seconds.** Start and end of each clip move to the
  nearest new frame, so clips that touch still touch, and no clip gets shorter
  than one frame. Changing the rate and back can move an edge by one frame. Undo
  brings back the exact values.
- Shots stay in seconds, and `offset` is a time inside the model file.
- Playback runs smoothly between frames. A pause stops on the nearest frame.
- Playback speed only changes the preview, not the length or an export.
- A shorter film asks first when clips go past its end. Those clips stay.

## What a frame shows

`src/sequence/evaluate.ts` calculates everything from the scene and the time.
Nothing adds up from frame to frame, so playing, jumping, and scrubbing backwards
give the same result. The order is:

1. Tracks that are muted, or not solo while another one is, are left out.
2. Motion gives each object its place in the space of its parent.
3. Parents and children are combined into world places.
4. Animation layers and their weights give the poses.
5. Visibility, lights, exposure, and fog get their values.
6. The shot of this time gives the camera. Its targets and focus use the places
   from step 3, so cameras follow moving characters.

`applyFrame` puts this into the live scene. The 3D view, camera preview, shot
pictures, and PNG export all use it. The scene data is only read, so playback
saves nothing and never changes the place that an object has without the timeline.

### Conflicts and gaps

- An upper track wins over a lower one with the same object and property.
- On one track, the clip that starts later wins.
- Before its first clip, everything has its own value from the scene.
- Motion, intensity, color, exposure, and fog **stay** where the last clip ended.
- Visible, hidden, on, and off **only count inside** their clip.
- Without an animation clip, a model plays its own clip from the Object tab, as in
  earlier versions. If it has none, it holds the last pose.
- A clip that repeats fills its length. One that does not holds its last pose.
- While playback loops, the time jumps back, and every object with it.

## Animation and blending

A clip on the timeline is an instance. Speed, offset, repeat, direction, and
blends belong to it, and the model file never changes. Several instances and
several characters can use the same file, and each has its own bones.

- **Hard change:** clips touch and have no blend.
- **Blend in:** the clip before goes on in the background and fades out.
- **Crossfade:** clips that overlap mix for the whole overlap.
- **Blend out:** fades to the animation of the object itself.

`PosePlayer` uses one Three.js `AnimationMixer` for each model. For each frame it
sets the time and weight of every action and then updates by zero seconds.

A clip from another model works when at least 60 % of the animated bones have the
same names (`compatibility.ts`). There is **no retargeting**, so different body
sizes can look wrong. **Root motion** in a file moves the model only inside its
clip. It does not move the object, and it jumps back at each repeat.

## Motion clips

A motion clip moves an object on a straight line from A to B, with linear, ease
in, ease out, or both. It can look along its path, turn from one rotation to
another, or keep its direction.

- **Space:** positions are in the space of the parent. For an object without a
  parent, this is the world. Moving an object to another parent converts the clips,
  so the path stays at the same place in the world.
- **Front:** models look along +Z. Cameras and lights look along −Z.
- **Editing:** type numbers, take over the current place of the object, or click a
  marker in the 3D view and drag its handles.
- **Paths** show in the editor only, never during playback, in a preview, or in a
  PNG. The view menu of the timeline hides them.
- While a motion clip decides the place of an object, the normal handles are
  hidden, because moving them would have no visible effect.

To walk from A to B, use a Walk clip and a motion clip at the same time. The
studio does **not** lock feet to the ground, find a way around furniture, or stop at
walls. The Inspector shows the speed of the movement, and says when feet can slide.
These are the average speeds of the feet of the starter models at speed 1. The
steps are not perfectly even, so a little sliding stays:

| Model | Walk speed |
| --- | --- |
| Person with color parts | 0.95 m/s |
| Cat with color parts | 0.20 m/s |

## Editing

- Drag clips to move them, also to tracks of the same kind. Drag an edge to trim.
- Trimming the start of an animation also moves its offset, so all other frames
  keep their pose. Trimming a movement or a light change makes it faster or slower.
- Splitting a movement or a change keeps both ends exact. With easing, the speed
  inside the two parts can differ a little from before.
- A drag is one undo step, and Escape brings everything back.
- Clips snap to the playhead, cuts, markers, the range, and other clips. The
  distance is 8 pixels at every zoom.
- A locked track cannot change. The tooltip on a clip with a warning says why it
  has no effect.
- Deleting an object also deletes its tracks. Undo returns both. A copy of an object
  gets copies of its tracks, and its paths are moved by the same distance.

## Shortcuts

Delete, copy, duplicate, and similar keys act on clips after a click in the
timeline or the Timeline tab. Everywhere else they act on objects. Text fields keep
all of their keys.

| Keys | Action |
| --- | --- |
| Space | Play or pause |
| ← → | One frame back or forward |
| Home, End | Start or end of the film |
| `[` `]` | Previous or next clip edge |
| `{` `}` | Previous or next marker |
| Delete, Backspace | Delete the selection |
| Cmd/Ctrl + C, X, V, D | Copy, cut, paste, duplicate |
| Cmd/Ctrl + A, or A | Select all clips |
| Escape | Clear the selection, or cancel a drag |
| X | Split at the playhead |
| Shift + Q, Shift + W | Trim start or end to the playhead |
| `<` `>` | Move clips by one frame |
| Shift + M | Add a marker |
| Shift + S | Snapping on or off |
| `=` `-` Shift + Z | Zoom in, zoom out, fit |
| Cmd/Ctrl + Z, + Shift | Undo, redo |

- Alt + ← → moves a clip that has the focus. Alt + Shift + ← → changes its end.
- Alt + ↑ ↓ on a track name moves the track. F2 renames it.
- Alt while dragging makes a copy. Shift while dragging on the ruler sets the range.
- Cmd/Ctrl and the mouse wheel zoom at the pointer.

## Saving

- Version 5 projects get an empty timeline and look the same as before. Their
  characters keep playing their own clip. "Copy the clip to the timeline" in the Object tab
  copies that clip to a track when the user wants it.
- `parseSequence` leaves out damaged clips, tracks, and markers and says so. The
  session keeps the original as a damaged copy, and an import shows the list.
- A track without its object stays and can be connected again.
- Projects from a newer version are refused, so unknown tracks are never lost.
- Models that only a clip uses are protected from deletion and are in packages.
- Markers and events are notes. The studio never runs anything from them.

## Adding a kind of track

Audio, facial expressions, and lip sync do not exist yet, and there are no controls
for them. A new kind needs:

1. An entry in `trackKinds` and a clip type in `types.ts`
2. A reader in `schema.ts` and a new schema version
3. A channel in `evaluate.ts`, and a `useFrameUpdate` where it shows
4. A name, an icon, a color, and fields in the Inspector

## Performance

- React renders only rows and clips that are on the screen.
- Clips are sorted once for each change of the timeline, not for each frame.
- Lights that a clip turns off stay in the scene with an intensity of zero.
  Removing them would make Three.js build all shaders again.
- Measured in headless Chrome on the development Mac: 124 tracks with 7,200 clips
  played at 60 frames per second, with 15 clips in the page. Playback wrote nothing
  to the database.
- More than 12 animated characters or 2,000 clips show a hint. Nothing is removed,
  and exports keep their quality.

## Limits

- Movements are straight lines. Curves and keyframes belong to phase 9.
- No foot locking, collisions, path finding, retargeting, or root motion.
- One animation shows on a whole model. Separate layers for the upper body or the
  face do not exist.
- Position and rotation only. A clip cannot change the scale.
- Cuts keep their seconds, so a cut can be between two frames after a new frame rate.
- Clips snap to frames and edges, but not to full seconds on the ruler.
- On a touch screen, tap a clip first and then drag it. Box selection and moving
  tracks need a mouse, or the menu of the track.
- The timeline zoom, closed rows, and the clipboard are not saved.
- No video export yet.
