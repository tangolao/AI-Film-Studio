export const panelIds = ["scene", "inspector", "timeline"] as const;

export type PanelId = (typeof panelIds)[number];
export type PanelSizes = Record<PanelId, number>;
export type PanelFlags = Record<PanelId, boolean>;
export type WindowSize = { width: number; height: number };

export const panelLimits: Record<
  PanelId,
  { min: number; max: number; initial: number }
> = {
  scene: { min: 160, max: 400, initial: 220 },
  inspector: { min: 200, max: 450, initial: 280 },
  timeline: { min: 130, max: 400, initial: 180 },
};

export const defaultSizes: PanelSizes = {
  scene: panelLimits.scene.initial,
  inspector: panelLimits.inspector.initial,
  timeline: panelLimits.timeline.initial,
};

export const defaultCollapsed: PanelFlags = {
  scene: false,
  inspector: false,
  timeline: false,
};

// Keep these two values in sync with the grid in App.css.
const TOPBAR_HEIGHT = 48;
const HANDLE_SIZE = 5;

// The 3D viewport never gets smaller than this while panels are resized.
const MIN_VIEWPORT = { width: 320, height: 200 };

export function clampSize(panel: PanelId, size: number, max = Infinity) {
  const limits = panelLimits[panel];
  const upper = Math.max(limits.min, Math.min(limits.max, max));
  return Math.round(Math.min(upper, Math.max(limits.min, size)));
}

/** The largest size a panel can take without covering the viewport. */
export function maxPanelSize(
  panel: PanelId,
  sizes: PanelSizes,
  collapsed: PanelFlags,
  windowSize: WindowSize,
) {
  if (panel === "timeline") {
    return clampSize(
      panel,
      Infinity,
      windowSize.height - TOPBAR_HEIGHT - HANDLE_SIZE - MIN_VIEWPORT.height,
    );
  }

  const other = panel === "scene" ? "inspector" : "scene";
  const otherSpace = collapsed[other] ? 0 : sizes[other] + HANDLE_SIZE;

  return clampSize(
    panel,
    Infinity,
    windowSize.width - otherSpace - HANDLE_SIZE - MIN_VIEWPORT.width,
  );
}

/**
 * Fits the saved sizes into the current window. The saved sizes stay untouched,
 * so the panels grow back when the window gets larger again.
 */
export function fitSizes(
  saved: PanelSizes,
  collapsed: PanelFlags,
  windowSize: WindowSize,
): PanelSizes {
  // Shrink the inspector first, then the scene panel if space is still missing.
  const inspector = clampSize(
    "inspector",
    saved.inspector,
    maxPanelSize("inspector", saved, collapsed, windowSize),
  );
  const sizes = { ...saved, inspector };

  return {
    scene: clampSize(
      "scene",
      saved.scene,
      maxPanelSize("scene", sizes, collapsed, windowSize),
    ),
    inspector,
    timeline: clampSize(
      "timeline",
      saved.timeline,
      maxPanelSize("timeline", sizes, collapsed, windowSize),
    ),
  };
}
