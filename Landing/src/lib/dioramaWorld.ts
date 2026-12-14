/**
 * Single source of truth for APEX Shots 02–06 diorama data, components, states,
 * and repo-grounded labels. Every string traces directly to CONCEPT.md / src/ / tests/.
 */

export type BlockStateSkin =
  | "planned"
  | "pinned"
  | "running"
  | "verified"
  | "failed"
  | "restored";

export type ModelRouteKind = "local" | "cloud";

export interface StepBlockSpec {
  id: number;
  code: string;
  title: string;
  label: string;
  route: ModelRouteKind;
  snapTag?: "SNAP 01" | "SNAP 02" | "SNAP 03";
  repoSource: string;
}

export const STEP_BLOCKS: readonly StepBlockSpec[] = [
  {
    id: 1,
    code: "01",
    title: "Inspect",
    label: "1. Inspect",
    route: "local",
    snapTag: "SNAP 01",
    repoSource: "Landing/src/lib/runTapeMachine.ts (TAPE_NODES[0]) + src/core/reflex.py",
  },
  {
    id: 2,
    code: "02",
    title: "Plan DAG",
    label: "2. Plan DAG",
    route: "cloud",
    repoSource: "Landing/src/lib/runTapeMachine.ts (TAPE_NODES[1]) + src/models/thinking_path.py",
  },
  {
    id: 3,
    code: "03",
    title: "Edit file",
    label: "3. Edit file",
    route: "cloud",
    snapTag: "SNAP 02",
    repoSource: "Landing/src/lib/runTapeMachine.ts (TAPE_NODES[2]) + src/core/harness.py",
  },
  {
    id: 4,
    code: "04",
    title: "Verify",
    label: "4. Verify",
    route: "local",
    repoSource: "Landing/src/lib/runTapeMachine.ts (TAPE_NODES[3]) + src/core/harness.py:_verify",
  },
  {
    id: 5,
    code: "05",
    title: "Run checks",
    label: "5. Run checks",
    route: "local",
    snapTag: "SNAP 03",
    repoSource: "Landing/src/lib/runTapeMachine.ts (TAPE_NODES[4]) + tests/test_harness_self_verification.py",
  },
] as const;

export const FILE_TILE_DATA = {
  filename: "src/calc.py",
  lines: ["def add(a, b):", "    return a + b"] as const,
  failAnnotation: "SyntaxError line 2",
  repoSource:
    "tests/test_harness_self_verification.py:22 (good.py) + Landing/src/lib/rewind.ts:14,17",
} as const;

export const DRAWER_DATA = {
  label: "backups/harness_ts/",
  tabs: ["01", "02", "03", "04"] as const,
  targetTab: "03",
  copyArcLabel: "shutil.copy2()",
  repoSource: "src/core/harness.py:667,791-803,1699-1714",
} as const;

export const GATE_DATA = {
  stationLabel: "VERIFY",
  stampLabel: "REJECTED",
  repoSource: "src/core/harness.py:1583-1600 + Landing/src/lib/rewind.ts:15",
} as const;

export const LANE_STATIONS = ["SNAPSHOT", "RUN", "VERIFY", "RESTORE"] as const;

export const EXTERNAL_SLIP_DATA = {
  title: "external API call",
  stamp: "NOT SNAPSHOTTED",
  repoSource: "Landing/src/lib/rewind.ts:34-35",
} as const;

export const ANATOMY_LABELS = ["STEP", "MODEL local", "SNAPSHOT", "VERIFY"] as const;

/**
 * Exhaustive list of every text string permitted to appear inside the 3D diorama
 * across Shots 02-06 and /dev/diorama. Verified by automated source-traceability test.
 */
export const DIORAMA_ALLOWED_STRINGS: readonly string[] = [
  ...STEP_BLOCKS.map((b) => b.label),
  ...ANATOMY_LABELS,
  "disk untouched",
  ...LANE_STATIONS,
  "local",
  "cloud",
  "backups/harness_ts/",
  "01",
  "02",
  "03",
  "04",
  "SNAP 01",
  "SNAP 02",
  "SNAP 03",
  FILE_TILE_DATA.filename,
  ...FILE_TILE_DATA.lines,
  FILE_TILE_DATA.failAnnotation,
  GATE_DATA.stampLabel,
  DRAWER_DATA.copyArcLabel,
  "RESTORED",
  EXTERNAL_SLIP_DATA.title,
  EXTERNAL_SLIP_DATA.stamp,
] as const;

export const ALL_BLOCK_SKINS: readonly BlockStateSkin[] = [
  "planned",
  "pinned",
  "running",
  "verified",
  "failed",
  "restored",
] as const;
