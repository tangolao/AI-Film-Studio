# Lighting, world, and final image

How Phase 6 works, and what it cannot do.

## Data

Everything is plain JSON in the project (schema version 4). Three.js objects
are made from it and never saved.

- A light is a scene object with the type `light` and `LightSettings`
  (`src/lighting/types.ts`). It moves, groups, locks, and copies like every other
  object. It shines along its own negative Z axis, so the direction is only the
  rotation. The target fields turn the light and are not saved twice.
- `scene.environment` holds the background, sky colors, sun, ambient light,
  reflections, HDR image, fog, and time of day. `preset` is only the generated
  scenery (River Run or nothing).
- `scene.render` holds the tone mapping, exposure, shadow quality, PNG size, and
  image effects. These belong to the project and have undo.
- The preview quality is a setting of this computer (`usePreferences`). It never
  changes the project or an exported image.
- A saved lighting in the library is a `LightingSetup`: lights, world, and
  exposure. The presets in `presets.ts` use the same type.

Wrong light, world, or render data is replaced by start values with a message,
so one bad number cannot lock a film. Version 3 projects start without shadows
and reflections, and with the same sun direction, so they look the same.

All values have a pure function between data and picture (`moodAt(hour)`,
`applyLight`, `World.update`), so keyframes in Phase 8 can change them over time.

## Drawing

`SceneRenderer` (`src/rendering/sceneRenderer.ts`) draws the 3D view and the
exported PNG with the same code.

1. `World` sets the background, sun, sky light, reflections, and fog. The sky and
   the reflection rooms are painted by our own code into a 256 × 128 HDR image.
   Three.js filters it for reflections (PMREM). Images are made again only when
   their colors change, and old ones are freed.
2. Shadow maps are drawn only after something changed (`shadowUpdates.ts`).
3. Without effects, the scene goes directly to the screen, as before.
4. With effects, it goes into a half float image: ambient occlusion, depth of
   field, bloom, then tone mapping, sRGB, color, grading, and vignette in one
   last step. A plain background color is added at the end, so it stays exact.
5. Grid, icons, and gizmo are drawn afterwards. The effects never touch them, and
   exported images never have them.

Fog: Three.js mixes fog after the tone mapping, but effects need it before.
Scenes with fog therefore always use step 4, so turning on an effect does not
change the fog. River Run keeps its original look until it gets an effect.

No package was added. The effects are small shaders in `shaders.ts`.

## Which light can do what

| Light | Shadows | Toon materials | Place matters |
| --- | --- | --- | --- |
| Directional, and the sun | Yes | Yes | Only for shadows |
| Point | Yes, six maps | Yes | Yes |
| Spot | Yes | Yes | Yes |
| Area | No | No | Yes |
| Hemisphere | No | Yes | No |
| Ambient | No | Yes | No |

Reflections light standard and physical materials, not toon or unlit ones.

## Limits

- Six lights can have shadows. A graphics card gives a material about 16
  textures, and more shadows could turn textured objects black. The studio
  refuses the next shadow with a message. It never removes a light. A preset or
  a copied light can still go over the limit, and then the Render tab warns.
- Shadows are not physically soft. Softness blurs the edge by the same amount
  everywhere. Clear materials cast no shadow, because colored shadows are not
  possible here.
- Objects do not appear in the reflections of other objects.
- Since Phase 7, cameras have their own depth of field. See
  [CAMERAS.md](CAMERAS.md).
- Ambient occlusion and depth of field only know the finished image. Things
  outside the picture have no effect, and clear objects blur with what is behind
  them.
- The time of day is a set of moods chosen by eye, not astronomy.
- The size of a PNG is limited by the graphics card. The studio shows a message
  when it is too large.
- HDR images must be upright and twice as wide as high, up to 8192 pixels wide
  and 200 MB. An 8192 pixel image needs about 256 MB of graphics memory.
