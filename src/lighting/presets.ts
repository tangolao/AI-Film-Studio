import { defaultTransform } from "../scene/factory";
import type { Vector } from "../scene/types";
import { kelvinToColor } from "./color";
import { rotationToward } from "./direction";
import { withTimePreset, type TimePreset } from "./timeOfDay";
import type {
  LightingSetup,
  LightSettings,
  LightType,
  SetupLight,
  WorldPart,
  WorldSettings,
} from "./types";
import { createLightSettings, defaultShadow, newWorld } from "./values";

/*
 * Ready lightings made of normal lights. They are built around the center of
 * the ground for a subject that is about 1.7 meters high and looks along +Z.
 */

type LightValues = Partial<Omit<LightSettings, "type" | "shadow">> & {
  shadow?: boolean | Partial<LightSettings["shadow"]>;
};

/** A light at a place that looks at a point. */
export function aimedLight(
  type: LightType,
  name: string,
  position: Vector,
  target: Vector,
  { shadow = false, kelvin = null, ...values }: LightValues = {},
): SetupLight {
  const distance = Math.hypot(
    ...position.map((value, axis) => value - target[axis]),
  );
  const light = createLightSettings(type, {
    ...(kelvin && { color: kelvinToColor(kelvin) }),
    ...values,
    kelvin,
    aimDistance: Math.max(0.01, distance),
  });
  light.shadow = {
    ...light.shadow,
    enabled: shadow !== false,
    ...(typeof shadow === "object" && shadow),
  };
  return {
    name,
    light,
    transform: {
      ...defaultTransform,
      position,
      rotation: rotationToward(position, target),
    },
  };
}

type WorldPatch = {
  [Part in WorldPart]?: Partial<WorldSettings[Part]>;
};

/** Changes some values and keeps all others. */
export function worldWith(
  patch: WorldPatch,
  start: WorldSettings = newWorld,
): WorldSettings {
  const next = structuredClone(start);
  for (const [part, values] of Object.entries(patch)) {
    Object.assign(next[part as WorldPart], values);
  }
  return next;
}

/** A dark or bright studio without a sun. */
function studio(background: string, ambient: number, reflections: number) {
  return worldWith({
    background: { mode: "color", color: background },
    ambient: { intensity: ambient },
    sun: { enabled: false },
    reflections: { source: "studio", intensity: reflections },
  });
}

function outdoors(time: TimePreset, patch: WorldPatch = {}) {
  return worldWith(patch, withTimePreset(newWorld, time));
}

/** Only an HDR image as background and light. */
export function hdriSetup(image: string): LightingSetup {
  return {
    lights: [],
    exposure: 1,
    world: {
      ...worldWith({
        background: { mode: "image" },
        reflections: { source: "image", intensity: 1 },
        ambient: { intensity: 0 },
        sun: { enabled: false },
      }),
      image,
    },
  };
}

const FACE: Vector = [0, 1.4, 0];
const BODY: Vector = [0, 1, 0];

export type LightingPreset = {
  id: string;
  name: string;
  description: string;
  setup: LightingSetup;
};

export const lightingPresets: LightingPreset[] = [
  {
    id: "three-point",
    name: "Three-point studio",
    description: "A key light, a soft fill light, and a rim light from behind.",
    setup: {
      exposure: 1,
      world: studio("#34373c", 0.35, 0.35),
      lights: [
        aimedLight("spot", "Key light", [2.6, 3.4, 3.2], BODY, {
          kelvin: 5200,
          intensity: 95,
          angle: 0.5,
          penumbra: 0.7,
          shadow: { radius: 4 },
        }),
        aimedLight("area", "Fill light", [-3.2, 1.9, 2.4], BODY, {
          kelvin: 6500,
          intensity: 3.2,
          width: 1.8,
          height: 1.8,
        }),
        aimedLight("spot", "Rim light", [-1.6, 3.2, -3], FACE, {
          kelvin: 7000,
          intensity: 45,
          angle: 0.45,
          penumbra: 0.6,
        }),
      ],
    },
  },
  {
    id: "portrait",
    name: "Character portrait",
    description: "Soft light near the face with a clear edge on the hair.",
    setup: {
      exposure: 1.05,
      world: studio("#4a3f3d", 0.45, 0.45),
      lights: [
        aimedLight("area", "Key light", [1.5, 2.2, 2.2], FACE, {
          kelvin: 4800,
          intensity: 8,
          width: 1.4,
          height: 1.4,
        }),
        // Area lights have no shadows, so a weak spot light adds them.
        aimedLight("spot", "Shadow light", [1.7, 2.8, 2.6], FACE, {
          kelvin: 4800,
          intensity: 26,
          angle: 0.5,
          penumbra: 1,
          shadow: { radius: 6 },
        }),
        aimedLight("spot", "Hair light", [-1.2, 3, -2.2], FACE, {
          kelvin: 3800,
          intensity: 60,
          angle: 0.4,
          penumbra: 0.7,
        }),
      ],
    },
  },
  {
    id: "soft-daylight",
    name: "Soft daylight",
    description: "A bright day with gentle shadows, for happy scenes.",
    setup: {
      exposure: 0.95,
      world: outdoors("morning", {
        sun: { intensity: 2.4, shadow: { ...defaultShadow, radius: 5, strength: 0.8 } },
        ambient: { intensity: 1.4 },
        reflections: { intensity: 0.6 },
      }),
      lights: [],
    },
  },
  {
    id: "warm-room",
    name: "Warm living room",
    description: "Daylight from a window on the left and a warm lamp.",
    setup: {
      exposure: 1,
      world: worldWith({
        background: { color: "#b9a68f" },
        ambient: { color: "#ffe9cf", groundColor: "#7a5a42", intensity: 0.9 },
        sun: { enabled: false },
        reflections: { source: "room", intensity: 0.45 },
      }),
      lights: [
        aimedLight("spot", "Window light", [-4, 4, 1.5], [0, 0.6, 0], {
          kelvin: 5600,
          intensity: 130,
          angle: 0.55,
          penumbra: 0.6,
          shadow: { radius: 4 },
        }),
        aimedLight("point", "Lamp", [1.8, 1.7, -0.8], BODY, {
          kelvin: 2700,
          intensity: 9,
          distance: 8,
        }),
        aimedLight("area", "Bounce light", [2.6, 2.3, 2.6], BODY, {
          kelvin: 3600,
          intensity: 1.6,
          width: 2,
          height: 2,
        }),
      ],
    },
  },
  {
    id: "cozy-evening",
    name: "Cozy evening",
    description: "Lamps and a fireplace glow in a dark room.",
    setup: {
      exposure: 1.1,
      world: worldWith({
        background: { color: "#241c22" },
        ambient: { color: "#8a6a74", groundColor: "#2c1d1a", intensity: 0.45 },
        sun: { enabled: false },
        reflections: { source: "room", intensity: 0.18 },
      }),
      lights: [
        aimedLight("point", "Lamp", [1.7, 1.8, 0.6], BODY, {
          kelvin: 2400,
          intensity: 14,
          distance: 9,
          shadow: { radius: 4, bias: -0.002 },
        }),
        aimedLight("point", "Fire", [-1.8, 0.4, 1], BODY, {
          kelvin: 1800,
          intensity: 7,
          distance: 6,
        }),
        aimedLight("spot", "Blue edge", [-2, 3, -3], FACE, {
          color: "#6f8fd8",
          intensity: 32,
          angle: 0.5,
          penumbra: 0.8,
        }),
      ],
    },
  },
  {
    id: "moonlit-room",
    name: "Moonlit room",
    description: "Cold light from a window in a dark room.",
    setup: {
      exposure: 1.1,
      world: worldWith({
        background: { color: "#0c1426" },
        ambient: { color: "#4d669f", groundColor: "#141a2b", intensity: 0.5 },
        sun: { enabled: false },
        reflections: { source: "neutral", intensity: 0.05 },
      }),
      lights: [
        aimedLight("spot", "Moonlight", [-3, 4.2, -2.4], [0.2, 0.4, 0.4], {
          color: "#9db9ff",
          intensity: 95,
          angle: 0.42,
          penumbra: 0.35,
          shadow: { radius: 2.5 },
        }),
        aimedLight("area", "Sky fill", [2.8, 2.4, 2.6], BODY, {
          color: "#5a77bd",
          intensity: 0.9,
          width: 2,
          height: 2,
        }),
      ],
    },
  },
  {
    id: "rainy-day",
    name: "Rainy-day atmosphere",
    description: "Gray, soft light with fog. It does not make rain.",
    setup: {
      exposure: 0.9,
      world: outdoors("overcast", {
        sky: { top: "#74818d", horizon: "#a5afb5", ground: "#5d6364" },
        sun: { intensity: 0.45, shadow: { ...defaultShadow, radius: 8, strength: 0.6 } },
        ambient: { color: "#c5d0d9", intensity: 1.35 },
        fog: { mode: "exponential", color: "#9aa5ac", density: 0.045 },
      }),
      lights: [],
    },
  },
  {
    id: "dramatic",
    name: "Dramatic cinematic",
    description: "One hard warm light against cold darkness.",
    setup: {
      exposure: 1.1,
      world: studio("#0d1117", 0.12, 0.08),
      lights: [
        aimedLight("spot", "Key light", [3.2, 2.8, 0.8], FACE, {
          kelvin: 3400,
          intensity: 130,
          angle: 0.4,
          penumbra: 0.25,
          shadow: { radius: 1.5 },
        }),
        aimedLight("spot", "Cold rim light", [-2.8, 2.6, -2.4], FACE, {
          color: "#6ea6ff",
          intensity: 120,
          angle: 0.45,
          penumbra: 0.5,
        }),
      ],
    },
  },
  {
    id: "sunset",
    name: "Sunset exterior",
    description: "A low orange sun with long shadows and light fog.",
    setup: {
      exposure: 1,
      world: outdoors("sunset", {
        sun: { elevation: 9, shadow: { ...defaultShadow, size: 16, far: 90 } },
        fog: { mode: "exponential", density: 0.012 },
      }),
      lights: [
        aimedLight("spot", "Sky fill", [-3, 3, 4], BODY, {
          color: "#a9b8ff",
          intensity: 14,
          angle: 0.7,
          penumbra: 1,
        }),
      ],
    },
  },
  {
    id: "cartoon",
    name: "Cartoon studio",
    description: "Bright, even light with clear shapes for toon materials.",
    setup: {
      exposure: 1,
      world: worldWith({
        background: { color: "#8fcbe0" },
        ambient: { color: "#ffffff", groundColor: "#d9c7e8", intensity: 1.5 },
        sun: {
          enabled: true,
          color: "#fff3dc",
          intensity: 2.6,
          azimuth: 40,
          elevation: 48,
          shadow: { ...defaultShadow, radius: 1, strength: 0.7 },
        },
        reflections: { source: "neutral", intensity: 0.25 },
      }),
      lights: [
        aimedLight("spot", "Rim light", [-2.4, 3.2, -3], FACE, {
          color: "#fff0ff",
          intensity: 70,
          angle: 0.5,
          penumbra: 0.4,
        }),
      ],
    },
  },
  {
    id: "product",
    name: "Product photography",
    description: "Large soft panels on a white background.",
    setup: {
      exposure: 1,
      world: worldWith({
        background: { color: "#eceded" },
        ambient: { color: "#ffffff", groundColor: "#d6d6d6", intensity: 1.1 },
        sun: { enabled: false },
        reflections: { source: "studio", intensity: 0.75 },
      }),
      lights: [
        aimedLight("area", "Left panel", [-2.6, 2.4, 1.8], [0, 0.5, 0], {
          intensity: 5,
          width: 1.6,
          height: 2.2,
        }),
        aimedLight("area", "Right panel", [2.6, 2, 1.4], [0, 0.5, 0], {
          intensity: 3.4,
          width: 1.4,
          height: 2.2,
        }),
        aimedLight("spot", "Top light", [0.4, 4.6, 0.6], [0, 0.3, 0], {
          intensity: 60,
          angle: 0.5,
          penumbra: 1,
          shadow: { radius: 8, strength: 0.7 },
        }),
      ],
    },
  },
  {
    id: "inspection",
    name: "Neutral material inspection",
    description: "White light from all sides, to judge colors and surfaces.",
    setup: {
      exposure: 1,
      world: worldWith({
        background: { color: "#5b5d60" },
        ambient: { color: "#ffffff", groundColor: "#bdbdbd", intensity: 0.8 },
        sun: {
          enabled: true,
          color: "#ffffff",
          intensity: 2,
          azimuth: 35,
          elevation: 50,
          shadow: { ...defaultShadow, radius: 3 },
        },
        reflections: { source: "neutral", intensity: 0.8 },
      }),
      lights: [],
    },
  },
];
