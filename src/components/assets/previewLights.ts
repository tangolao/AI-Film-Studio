/** Light setups for the preview. They never change the light of a scene. */
export const previewLights = {
  studio: { label: "Studio light", sky: 1.8, sun: 3, place: [4, 7, 5] },
  daylight: { label: "Daylight", sky: 2.6, sun: 4.5, place: [2, 9, 2] },
  side: { label: "Side light", sky: 0.35, sun: 4.5, place: [8, 2.5, 1] },
} as const;
export type PreviewLight = keyof typeof previewLights;
