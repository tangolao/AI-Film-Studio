import { mixColors } from "./color";
import type { WorldSettings } from "./types";

/*
 * Simple moods for the time of day. The values are chosen by eye for animated
 * films. The sun path is not an astronomical calculation.
 */

type Mood = {
  hour: number;
  sky: WorldSettings["sky"];
  sun: { color: string; intensity: number; azimuth: number; elevation: number };
  ambient: WorldSettings["ambient"];
  fog: string;
};

/** In the order of the day. The studio blends between two neighbors. */
const moods: Mood[] = [
  {
    hour: 0,
    sky: { top: "#050a1c", horizon: "#16233f", ground: "#0b0f18", glow: 0.15 },
    sun: { color: "#93aede", intensity: 0.5, azimuth: 215, elevation: 48 },
    ambient: { color: "#4a5f91", groundColor: "#1a2030", intensity: 0.55 },
    fog: "#121c33",
  },
  {
    hour: 5,
    sky: { top: "#17264f", horizon: "#56679a", ground: "#23283a", glow: 0.2 },
    sun: { color: "#8fa8dd", intensity: 0.35, azimuth: 95, elevation: 12 },
    ambient: { color: "#6d82ba", groundColor: "#2c3246", intensity: 0.9 },
    fog: "#4b5b8a",
  },
  {
    hour: 6,
    sky: { top: "#4c6ea8", horizon: "#f8b28a", ground: "#6b5a5c", glow: 0.9 },
    sun: { color: "#ffb27a", intensity: 2.2, azimuth: 90, elevation: 8 },
    ambient: { color: "#c7b6cf", groundColor: "#6a5a5e", intensity: 0.9 },
    fog: "#eab59a",
  },
  {
    hour: 9,
    sky: { top: "#4f8fd6", horizon: "#d4e8f4", ground: "#80857a", glow: 0.5 },
    sun: { color: "#fff0d6", intensity: 3.2, azimuth: 65, elevation: 34 },
    ambient: { color: "#dcebfa", groundColor: "#84867c", intensity: 1.1 },
    fog: "#d3e3ee",
  },
  {
    hour: 12,
    sky: { top: "#3f86d8", horizon: "#c6e0f3", ground: "#8a8f84", glow: 0.35 },
    sun: { color: "#fffaf0", intensity: 3.8, azimuth: 20, elevation: 66 },
    ambient: { color: "#e6f1fb", groundColor: "#8f9288", intensity: 1.2 },
    fog: "#cfe1ee",
  },
  {
    hour: 15,
    sky: { top: "#4c8bcf", horizon: "#e2e6e0", ground: "#8a8779", glow: 0.45 },
    sun: { color: "#ffedcb", intensity: 3.4, azimuth: 320, elevation: 42 },
    ambient: { color: "#e6e8ea", groundColor: "#8c867a", intensity: 1.1 },
    fog: "#dcdfd9",
  },
  {
    hour: 18,
    sky: { top: "#5e86b8", horizon: "#ffb765", ground: "#7a5f48", glow: 1.3 },
    sun: { color: "#ffa850", intensity: 4.4, azimuth: 295, elevation: 12 },
    ambient: { color: "#e2c4b4", groundColor: "#7c6048", intensity: 0.7 },
    fog: "#f3bd7e",
  },
  {
    hour: 19,
    sky: { top: "#46558e", horizon: "#ff8a5c", ground: "#584450", glow: 1.2 },
    sun: { color: "#ff8a4f", intensity: 2.6, azimuth: 285, elevation: 5 },
    ambient: { color: "#b795b3", groundColor: "#57434e", intensity: 0.8 },
    fog: "#e58d6d",
  },
  {
    hour: 20,
    sky: { top: "#14244f", horizon: "#4d6aa6", ground: "#20273a", glow: 0.25 },
    sun: { color: "#8fa8e0", intensity: 0.4, azimuth: 270, elevation: 14 },
    ambient: { color: "#6483c4", groundColor: "#28304a", intensity: 0.9 },
    fog: "#40588e",
  },
  {
    hour: 22,
    sky: { top: "#070d22", horizon: "#1b2948", ground: "#0d111c", glow: 0.15 },
    sun: { color: "#8fa9da", intensity: 0.45, azimuth: 240, elevation: 36 },
    ambient: { color: "#4b6094", groundColor: "#1b2132", intensity: 0.6 },
    fog: "#17223c",
  },
];

/** Moods that do not belong to one time of the day. */
const weather = {
  moonlight: {
    hour: 0,
    sky: { top: "#0a1534", horizon: "#2b4270", ground: "#10182a", glow: 0.5 },
    sun: { color: "#a9c4ff", intensity: 1.5, azimuth: 200, elevation: 40 },
    ambient: { color: "#5873ab", groundColor: "#1d2740", intensity: 0.6 },
    fog: "#22355c",
  },
  overcast: {
    hour: 12,
    sky: { top: "#9aa6b0", horizon: "#cdd3d6", ground: "#7d807e", glow: 0.05 },
    sun: { color: "#eef2f5", intensity: 0.7, azimuth: 30, elevation: 62 },
    ambient: { color: "#dfe5ea", groundColor: "#8a8d8b", intensity: 1.7 },
    fog: "#c3cace",
  },
} satisfies Record<string, Mood>;

const mix = (from: number, to: number, amount: number) =>
  from + (to - from) * amount;

/** Takes the shorter way around the circle. */
function mixAngle(from: number, to: number, amount: number) {
  const distance = ((to - from + 540) % 360) - 180;
  return (from + distance * amount + 360) % 360;
}

function mixMoods(a: Mood, b: Mood, amount: number): Mood {
  const color = (from: string, to: string) => mixColors(from, to, amount);
  return {
    hour: 0,
    sky: {
      top: color(a.sky.top, b.sky.top),
      horizon: color(a.sky.horizon, b.sky.horizon),
      ground: color(a.sky.ground, b.sky.ground),
      glow: mix(a.sky.glow, b.sky.glow, amount),
    },
    sun: {
      color: color(a.sun.color, b.sun.color),
      intensity: mix(a.sun.intensity, b.sun.intensity, amount),
      azimuth: mixAngle(a.sun.azimuth, b.sun.azimuth, amount),
      elevation: mix(a.sun.elevation, b.sun.elevation, amount),
    },
    ambient: {
      color: color(a.ambient.color, b.ambient.color),
      groundColor: color(a.ambient.groundColor, b.ambient.groundColor),
      intensity: mix(a.ambient.intensity, b.ambient.intensity, amount),
    },
    fog: color(a.fog, b.fog),
  };
}

/** The mood at any hour from 0 to 24. An animation can use this later. */
export function moodAt(hour: number): Mood {
  const time = ((hour % 24) + 24) % 24;
  const after = moods.findIndex((mood) => mood.hour > time);
  const next = after === -1 ? { ...moods[0], hour: 24 } : moods[after];
  const last = moods.at(after === -1 ? -1 : after - 1) as Mood;
  return mixMoods(last, next, (time - last.hour) / (next.hour - last.hour));
}

/** Changes the light, the sky, and the fog color, and keeps everything else. */
function withMood(
  world: WorldSettings,
  mood: Mood,
  hour: number | null,
): WorldSettings {
  const { background, reflections } = world;
  return {
    ...world,
    // A studio color or an image would hide the new sky.
    background: { ...background, mode: "sky" },
    reflections: { ...reflections, source: "sky" },
    sky: mood.sky,
    ambient: mood.ambient,
    sun: { ...world.sun, ...mood.sun, enabled: true },
    fog: { ...world.fog, color: mood.fog },
    hour,
  };
}

export function withHour(world: WorldSettings, hour: number) {
  return withMood(world, moodAt(hour), hour);
}

export const timePresets = [
  { id: "sunrise", name: "Sunrise", hour: 6 },
  { id: "morning", name: "Morning", hour: 9 },
  { id: "midday", name: "Midday", hour: 12 },
  { id: "afternoon", name: "Afternoon", hour: 15 },
  { id: "golden", name: "Golden hour", hour: 18 },
  { id: "sunset", name: "Sunset", hour: 19 },
  { id: "blue", name: "Blue hour", hour: 20 },
  { id: "night", name: "Night", hour: 22 },
  { id: "moonlight", name: "Moonlight", hour: null },
  { id: "overcast", name: "Overcast", hour: null },
] as const;
export type TimePreset = (typeof timePresets)[number]["id"];

export function withTimePreset(
  world: WorldSettings,
  id: TimePreset,
): WorldSettings {
  if (id === "moonlight" || id === "overcast") {
    return withMood(world, weather[id], null);
  }
  const { hour } = timePresets.find((item) => item.id === id) ?? { hour: 12 };
  return withHour(world, hour ?? 12);
}
