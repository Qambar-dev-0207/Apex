/**
 * Single source of truth for Shot 06 (REWIND) copy, beats, and 3D labels.
 * Imported by shots.ts, StoryboardShots.tsx, StoryboardHUD.tsx, and RewindSheetScene.tsx.
 */

export const REWIND_HEADLINE = "Scroll to rewind to the last clean file.";
export const REWIND_SUBLINE =
  "Torn edits drop out of frame while shutil.copy2() brings SNAP 03 back to the desk.";
export const REWIND_MARGIN_NOTE = "system rollback only (no external API undo)";
export const REWIND_SCOPE_LINE =
  "System rollback only: restores tracked files via shutil.copy2(); external network/API calls are not snapshotted.";

export const REVERT_LINES = [
  "src/calc.py         [SyntaxError line 2 — VERIFY FAIL]",
  "AgentHarness.done() [REJECTED — _last_verify_failed=True]",
  "backups/harness_ts/ [RESTORING SNAPSHOT VIA shutil.copy2]",
  "src/calc.py         [def add(a, b): return a + b — RESTORED]",
] as const;

export const REWIND_NODE_LABELS = [
  "1. Inspect",
  "2. Plan DAG",
  "3. Edit file",
  "4. Verify",
  "5. Run checks",
] as const;

export const REWIND_FAIL_NODE_INDEX = 3; // 4. Verify (NODE_X[3])

export const REWIND_TABS = ["01", "02", "03", "04"] as const;
export const REWIND_TARGET_TAB = "03";
export const REWIND_SCRAP_TEXT = "src/calc.py\nSyntaxError line 2";
export const REWIND_ARC_LABEL = "shutil.copy2()";
export const REWIND_API_SLIP_TITLE = "external API call";
export const REWIND_API_SLIP_STAMP = "NOT SNAPSHOTTED";
export const REWIND_HUD_RESTORING = "<< RESTORING CKPT 03";
export const REWIND_HUD_RESTORED = "RESTORED";

export interface RewindBeatState {
  s: number;
  rowIdx: 0 | 1 | 2 | 3;
  restored: boolean;
  /** 1 in BROKEN (0..0.15), retracts 1 -> 0 across TEAR OUT (0.15..0.28) */
  bleed: number;
  /** 0 before 0.16, tears jagged diagonal 0 -> 1 across 0.16..0.35 */
  tear: number;
  /** 0 -> 1 drop-out-of-frame progress for torn scraps across 0.15..0.35 */
  scrapDrop: number;
  /** 0 -> 1 arc retrieval progress of copied sheet 03 across 0.35..0.65 */
  retrieve: number;
  /** 0 -> 1 solid re-extrusion + hatched ghost fade across 0.65..0.85 */
  restoreBlocks: number;
  /** 0 -> 1 final settle across 0.85..1.0 */
  settle: number;
  /** 1.0 harsh/desaturated at s=0 easing to 0.0 warm by s=0.95 (pure function of s) */
  desaturation: number;
  /** Deterministic stepped flicker factor while broken (0..0.18), 1.0 afterwards */
  lampFlicker: number;
}

function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

export function getRewindBeat(rawS: number): RewindBeatState {
  const s = clamp01(rawS);

  let rowIdx: 0 | 1 | 2 | 3 = 0;
  if (s >= 0.65) rowIdx = 3;
  else if (s >= 0.35) rowIdx = 2;
  else if (s >= 0.15) rowIdx = 1;

  const bleed = s < 0.15 ? 1.0 : 1.0 - clamp01((s - 0.15) / 0.13);
  const tear = clamp01((s - 0.16) / 0.19);
  const scrapDrop = clamp01((s - 0.15) / 0.2);
  const retrieve = clamp01((s - 0.35) / 0.3);
  const restoreBlocks = clamp01((s - 0.65) / 0.2);
  const settle = clamp01((s - 0.85) / 0.15);

  const desaturation = 1.0 - clamp01((s - 0.12) / 0.78);
  // Deterministic scroll-stepped lamp flicker ONLY while broken (0 <= s < 0.18)
  let lampFlicker = 1.0;
  if (s < 0.18) {
    const stepIdx = Math.floor(s * 96);
    lampFlicker = stepIdx % 5 === 2 ? 0.78 : stepIdx % 7 === 4 ? 0.88 : 1.0;
  }

  return {
    s,
    rowIdx,
    restored: s >= 0.65,
    bleed,
    tear,
    scrapDrop,
    retrieve,
    restoreBlocks,
    settle,
    desaturation,
    lampFlicker,
  };
}

/** Deterministic seeded offsets/rotations for the 3 torn edit scraps (zero physics engine). */
export const SCRAP_SEEDS = [
  {
    startX: 0.36,
    startZ: 0.18,
    startRotY: -0.14,
    dx: 1.55,
    dyDrop: -3.2,
    dz: 0.92,
    spinX: 1.4,
    spinY: -2.1,
    spinZ: -1.8,
  },
  {
    startX: 0.64,
    startZ: -0.16,
    startRotY: 0.22,
    dx: 1.85,
    dyDrop: -3.6,
    dz: -0.68,
    spinX: -1.9,
    spinY: 1.6,
    spinZ: 2.3,
  },
  {
    startX: 0.14,
    startZ: -0.28,
    startRotY: -0.31,
    dx: -1.45,
    dyDrop: -3.1,
    dz: -0.84,
    spinX: 1.2,
    spinY: 2.4,
    spinZ: 1.5,
  },
] as const;

export function getRewindSheetStrings(): string[] {
  return [
    REWIND_HEADLINE,
    REWIND_SUBLINE,
    REWIND_MARGIN_NOTE,
    REWIND_SCOPE_LINE,
    REWIND_SCRAP_TEXT,
    REWIND_ARC_LABEL,
    REWIND_API_SLIP_TITLE,
    REWIND_API_SLIP_STAMP,
    REWIND_HUD_RESTORING,
    REWIND_HUD_RESTORED,
    ...REVERT_LINES,
    ...REWIND_TABS,
    ...REWIND_NODE_LABELS,
  ];
}
