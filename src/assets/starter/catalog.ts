import type { AssetCategory } from "../types";

/*
 * Simple models that belong to this project. The code in tools/starter makes
 * them, and nothing comes from another author. They help to try the studio and
 * to block out scenes. They are not finished film characters.
 */

export const starterAuthor = "AI Film Studio";
export const starterLicense =
  "Original work of this project, made by its own code (tools/starter)";

export const starterTextureLicense =
  "Original work of this project, calculated by its own code (tools/buildStarterTextures.ts)";

export type StarterAsset = {
  file: string;
  name: string;
  category: AssetCategory;
  tags: string[];
  description: string;
};

export const starterAssets: StarterAsset[] = [
  {
    file: "cat-parts.glb",
    name: "Cat with color parts",
    category: "animals",
    tags: ["cat", "animated"],
    description:
      "A simple cartoon cat with bones, face shapes, and three clips. Fur, stripes, eyes, and nose have their own materials.",
  },
  {
    file: "person-parts.glb",
    name: "Person with color parts",
    category: "characters",
    tags: ["human", "animated"],
    description:
      "A simple cartoon person with bones, face shapes, and four clips. Skin, hair, shirt, trousers, shoes, and eyes have their own materials.",
  },
  {
    file: "chair.glb",
    name: "Chair",
    category: "furniture",
    tags: ["indoor"],
    description: "A wooden chair with a cushion.",
  },
  {
    file: "table.glb",
    name: "Table",
    category: "furniture",
    tags: ["indoor"],
    description: "A round wooden table.",
  },
  {
    file: "sofa.glb",
    name: "Sofa",
    category: "furniture",
    tags: ["indoor"],
    description: "A sofa for two with a pillow.",
  },
  {
    file: "bookshelf.glb",
    name: "Bookshelf",
    category: "furniture",
    tags: ["indoor"],
    description: "A bookshelf with books and a plant.",
  },
  {
    file: "lamp.glb",
    name: "Floor lamp",
    category: "furniture",
    tags: ["indoor"],
    description: "A floor lamp. The shade glows, but it needs a point light next to it to light the scene.",
  },
  {
    file: "tree.glb",
    name: "Tree",
    category: "nature",
    tags: ["outdoor"],
    description: "A tree with a round crown.",
  },
  {
    file: "pine.glb",
    name: "Pine tree",
    category: "nature",
    tags: ["outdoor"],
    description: "A pine tree.",
  },
  {
    file: "living-room.glb",
    name: "Living room",
    category: "environments",
    tags: ["indoor"],
    description: "A room with a window and a door. Two sides are open for the camera.",
  },
  {
    file: "garden.glb",
    name: "Garden",
    category: "environments",
    tags: ["outdoor"],
    description: "A garden with trees, a path, and a flat place in the middle.",
  },
];
