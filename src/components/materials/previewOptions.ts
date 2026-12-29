/** Choices for the material preview. They never change the open scene. */

export const previewShapes = {
  sphere: "Sphere",
  cube: "Cube",
  plane: "Plane",
  cylinder: "Cylinder",
};
export type PreviewShape = keyof typeof previewShapes;

/** Checks show how clear a transparent material is. */
export const previewBackgrounds = {
  gray: "Gray",
  dark: "Dark",
  light: "Light",
  checks: "Checks",
};
export type PreviewBackground = keyof typeof previewBackgrounds;

export const REFLECTIONS = "reflections";
