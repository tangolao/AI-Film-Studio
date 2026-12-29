# Asset licenses

## Starter models

`public/models/starter/*.glb` are original work of this project. The code in
`tools/starter` makes every shape, color, and movement. They contain no files,
scans, or textures from other authors.

They are simple models to try the studio and to block out scenes. They are not
finished film characters.

| File | Content |
| --- | --- |
| `cat-parts.glb` | Cat with 18 bones, 3 face shapes, 3 clips, and 11 materials |
| `person-parts.glb` | Person with 18 bones, 4 face shapes, 4 clips, and 10 materials |
| `cat.glb`, `person.glb` | The first versions with painted colors. They stay for projects that use them. |
| `chair.glb`, `table.glb`, `sofa.glb`, `bookshelf.glb`, `lamp.glb` | Furniture |
| `tree.glb`, `pine.glb` | Trees |
| `living-room.glb` | Indoor environment |
| `garden.glb` | Outdoor environment |

Choose a license for them, and for the textures below, before the project becomes
public or is sold.

## Starter textures and materials

`public/textures/starter/*.png` are original work of this project. The code in
`tools/buildStarterTextures.ts` calculates every pattern. The starter materials
are settings in `src/materials/presets.ts`. They are simple approximations. They
do not simulate hair, light inside skin, cloth, or water.

## Imported models and images

The studio shows the author and license that a file contains. Check them before
you use a model in a film. The studio cannot decide if a use is allowed.

## Lighting, skies, and ready scenes

All skies, reflection rooms, time of day colors, lighting presets, and light
icons are original work of this project. Its own code draws them
(`src/lighting/`). The ready scenes and
starter films only use the starter models above. The studio
contains no HDR image from another author and never downloads one. The user is
responsible for the license of imported HDR and EXR files, and can write it down
in the library.

## Software in the studio

The model loaders, the Draco and Meshopt decoders, and fflate come with Three.js.
Their licenses are MIT and Apache 2.0.
