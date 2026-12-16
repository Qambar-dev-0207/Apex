"use client";

export type SubsystemName =
  | "postfx"
  | "dof"
  | "dust"
  | "grain"
  | "afterimage"
  | "html"
  | "ink"
  | "shadows"
  | "sketch"
  | "hud"
  | "lenis"
  | "pen";

export type QualityTier = 1 | 2 | 3;

export interface PerfFlags {
  perfOverlay: boolean;
  tierOverride: QualityTier | null;
  off: Record<SubsystemName, boolean>;
  offList: SubsystemName[];
}

const ALL_SUBSYSTEMS: readonly SubsystemName[] = [
  "postfx",
  "dof",
  "dust",
  "grain",
  "afterimage",
  "html",
  "ink",
  "shadows",
  "sketch",
  "hud",
  "lenis",
  "pen",
];

let cachedSearch: string | null = null;
let cachedFlags: PerfFlags = {
  perfOverlay: false,
  tierOverride: null,
  off: {
    postfx: false,
    dof: false,
    dust: false,
    grain: false,
    afterimage: false,
    html: false,
    ink: false,
    shadows: false,
    sketch: false,
    hud: false,
    lenis: false,
    pen: false,
  },
  offList: [],
};

/**
 * Parses ?perf=1, ?tier=1..3, and ?off=... once per URL search string (zero per-frame allocations).
 */
export function getPerfFlags(): PerfFlags {
  if (typeof window === "undefined") return cachedFlags;
  const search = window.location.search;
  if (search === cachedSearch) return cachedFlags;

  const params = new URLSearchParams(search);
  const perfOverlay = params.get("perf") === "1";

  const tierRaw = params.get("tier");
  let tierOverride: QualityTier | null = null;
  if (tierRaw === "1" || tierRaw === "2" || tierRaw === "3") {
    tierOverride = Number(tierRaw) as QualityTier;
  }

  const offRaw = (params.get("off") ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const offRecord = { ...cachedFlags.off };
  for (const key of ALL_SUBSYSTEMS) {
    offRecord[key] = offRaw.includes(key);
  }

  cachedSearch = search;
  cachedFlags = {
    perfOverlay,
    tierOverride,
    off: offRecord,
    offList: ALL_SUBSYSTEMS.filter((k) => offRecord[k]),
  };
  return cachedFlags;
}

export interface PerfRuntimeSnapshot {
  fps: number;
  cpuFrameMs: number;
  cpuP95Ms: number;
  dpr: number;
  geometries: number;
  textures: number;
  calls: number;
  triangles: number;
  estTextureMB: number;
  usedJSHeapMB: number | null;
  longTaskCount: number;
  maxLongTaskMs: number;
  activeTier: QualityTier;
  stableFrameStreak: number;
  thermalLocked: boolean;
  thermalDowngradeReason: string | null;
  isMobileTiered: boolean;
  vramBudgetMB: number;
  vendor: string;
  renderer: string;
  isSoftwareRenderer: boolean;
  cameraYaw: number;
  cameraPitch: number;
  cameraDist: number;
}

export const perfRuntime: PerfRuntimeSnapshot = {
  fps: 0,
  cpuFrameMs: 0,
  cpuP95Ms: 0,
  dpr: 1,
  geometries: 0,
  textures: 0,
  calls: 0,
  triangles: 0,
  estTextureMB: 0,
  usedJSHeapMB: null,
  longTaskCount: 0,
  maxLongTaskMs: 0,
  activeTier: 3,
  stableFrameStreak: 0,
  thermalLocked: false,
  thermalDowngradeReason: null,
  isMobileTiered: false,
  vramBudgetMB: 80,
  vendor: "unknown",
  renderer: "unknown",
  isSoftwareRenderer: false,
  cameraYaw: 0,
  cameraPitch: 0,
  cameraDist: 0,
};
