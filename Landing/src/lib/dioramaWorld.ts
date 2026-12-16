import { getRewindBeat } from "./rewind";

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

export const HARNESS_VERBS = ["plan", "snapshot", "verify", "restore"] as const;

export const HARNESS_STORY_LABELS = [
  "AI agent",
  "harness",
  "APEX",
  ...HARNESS_VERBS,
] as const;

/**
 * Exhaustive list of every text string permitted to appear inside the 3D diorama
 * across Shots 02-06 and /dev/diorama. Verified by automated source-traceability test.
 */
export const DIORAMA_ALLOWED_STRINGS: readonly string[] = [
  ...STEP_BLOCKS.map((b) => b.label),
  ...ANATOMY_LABELS,
  ...HARNESS_STORY_LABELS,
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

function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export const DIORAMA_BLOCK_REST_POS: readonly [number, number][] = [
  [-0.96, -0.46], // 1. Inspect
  [0.0, -0.46], // 2. Plan DAG
  [0.96, -0.46], // 3. Edit file
  [0.86, 0.36], // 4. Verify
  [-0.86, 0.36], // 5. Run checks
] as const;

export interface BlockRuntimeState {
  visible: boolean;
  position: [number, number, number];
  scale: number;
  foldY: number;
  skin: BlockStateSkin;
  runProgress: number;
  restoreProgress: number;
  cloudLift: number;
  showSnapTag: boolean;
  showModelBadge: boolean;
  vfxBurst: number;
}

export interface SnapTagFlightState {
  visible: boolean;
  label: "SNAP 01" | "SNAP 02" | "SNAP 03";
  position: [number, number, number];
  rotationZ: number;
}

export interface HarnessRigState {
  visible: boolean;
  assemble: number;
  tetherClipped: boolean;
  tetherTaut: number;
  spoolWind: number;
  penRested: boolean;
  showAgentTag: boolean;
  showHarnessTag: boolean;
  showWrapVerbs: boolean;
}

export interface DioramaWorldState {
  active: boolean;
  shotIndex: number;
  localProgress: number;
  /** Shot 02 Anatomy Beat (Block 1 layer explosion) */
  anatomy: {
    active: boolean;
    explode: number;
    labelOpacity: number;
  };
  /** PLAN Layer (translucent tracing sheet) */
  planSheet: {
    visible: boolean;
    y: number;
    opacity: number;
    showUntouchedNote: boolean;
  };
  /** Physical dependency cords between blocks 1..5 */
  cordsProgress: number;
  /** HARNESS LANE signpost */
  lane: {
    visible: boolean;
    activeStation: "SNAPSHOT" | "RUN" | "VERIFY" | "RESTORE" | null;
  };
  /** Blocks 1..5 */
  blocks: BlockRuntimeState[];
  /** Flying SNAP tag moving into drawer during Shot 03 */
  flyingTag: SnapTagFlightState;
  /** BACKUPS DRAWER (`backups/harness_ts/`) */
  drawer: {
    visible: boolean;
    position: [number, number, number];
    activeTabIdx: number;
    copyExtract: number;
  };
  /** Duplicating snapshot tile sliding from FileTile into Drawer during Shot 03 */
  snapCopyTile: {
    visible: boolean;
    position: [number, number, number];
    rotation: [number, number, number];
    scale: number;
  };
  /** Desk FILE TILE (`src/calc.py`) */
  fileTile: {
    visible: boolean;
    position: [number, number, number];
    scale: number;
    editProgress: number;
    failed: boolean;
    restored: boolean;
  };
  /** VERIFY GATE arch across lane */
  verifyGate: {
    visible: boolean;
    position: [number, number, number];
    gateState: "idle" | "pass" | "fail";
    stampBounce: number;
  };
  /** External API call slip ("NOT SNAPSHOTTED") unaffected by rollback */
  externalSlip: {
    visible: boolean;
    position: [number, number, number];
  };
  /** Dashed `shutil.copy2()` arc badge during Shot 06 snapshot retrieval */
  copyArcBadge: {
    visible: boolean;
    position: [number, number, number];
    progress: number;
  };
  /** Detached red-struck `src/calc.py` dropping out of frame during Shot 06 TEAR OUT */
  damagedTileDrop: {
    visible: boolean;
    position: [number, number, number];
    rotation: [number, number, number];
    scale: number;
  };
  /** Active label list currently legible in frame (for HUD/test max<=6 enforcement) */
  visibleLabels: string[];
  /** Unified cobalt harness rig, tether tension, spool rewind & pen rest state */
  harnessRig: HarnessRigState;
}

/**
 * Pure function mapping global scroll progress p in [0..1] to every 3D object's transform & state.
 * Covers Shots 02 (idx=1), 03 (idx=2), 04 (idx=3), 05 (idx=4), and 06 (idx=5).
 */
export function evaluateDioramaWorld(
  shotIndex: number,
  localProgress: number
): DioramaWorldState {
  const lp = clamp01(localProgress);
  const active = shotIndex >= 1 && shotIndex <= 5;

  const defaultBlocks: BlockRuntimeState[] = STEP_BLOCKS.map((_, i) => ({
    visible: false,
    position: [DIORAMA_BLOCK_REST_POS[i][0], 0.48, DIORAMA_BLOCK_REST_POS[i][1]],
    scale: 0.62,
    foldY: 1,
    skin: "planned",
    runProgress: 0,
    restoreProgress: 1,
    cloudLift: 0,
    showSnapTag: false,
    showModelBadge: false,
    vfxBurst: 0,
  }));

  if (!active) {
    return {
      active: false,
      shotIndex,
      localProgress: lp,
      anatomy: { active: false, explode: 0, labelOpacity: 0 },
      planSheet: { visible: false, y: 0.02, opacity: 0, showUntouchedNote: false },
      cordsProgress: 0,
      lane: { visible: false, activeStation: null },
      blocks: defaultBlocks,
      flyingTag: { visible: false, label: "SNAP 01", position: [0, 0, 0], rotationZ: 0 },
      drawer: { visible: false, position: [-0.88, 0, 0.42], activeTabIdx: 0, copyExtract: 0 },
      snapCopyTile: { visible: false, position: [0, 0, 0], rotation: [0, 0, 0], scale: 0.65 },
      fileTile: {
        visible: false,
        position: [0.88, 0, 0.44],
        scale: 0.68,
        editProgress: 0,
        failed: false,
        restored: false,
      },
      verifyGate: { visible: false, position: [1.04, 0.01, 0.02], gateState: "idle", stampBounce: 0 },
      externalSlip: { visible: false, position: [1.24, 0.01, 0.58] },
      copyArcBadge: { visible: false, position: [-0.34, 0.56, 0.64], progress: 0 },
      damagedTileDrop: { visible: false, position: [0.36, 0, 0.68], rotation: [0, 0, 0], scale: 0.62 },
      visibleLabels: [],
      harnessRig: {
        visible: false,
        assemble: 0,
        tetherClipped: false,
        tetherTaut: 0,
        spoolWind: 0,
        penRested: false,
        showAgentTag: shotIndex === 0,
        showHarnessTag: false,
        showWrapVerbs: false,
      },
    };
  }

  // ── SHOT 02: PLAN + WRAP MOMENT (Anatomy Beat 0..0.30 -> Plan 0.30..0.58 -> Cobalt Harness Wrap Hold 0.58..1.00)
  if (shotIndex === 1) {
    const inAnatomy = lp < 0.32;
    const explodeUp = clamp01(lp / 0.11);
    const explodeDown = 1 - clamp01((lp - 0.21) / 0.10);
    const anatomyExplode = inAnatomy ? Math.min(explodeUp, explodeDown) : 0;
    const labelOpacity = inAnatomy
      ? Math.min(clamp01((lp - 0.04) / 0.07), 1 - clamp01((lp - 0.22) / 0.08))
      : 0;

    // Transition Block 1 smoothly from hero anatomy origin [0, 0.06, 0.04] to graph slot [-0.96, y, -0.46]
    const moveToSlotT = easeInOutCubic((lp - 0.26) / 0.14);
    const sheetRiseT = easeOutCubic((lp - 0.28) / 0.20);
    const planY = lerp(0.02, 0.46, sheetRiseT);
    const cordsProgress = clamp01((lp - 0.38) / 0.12);
    // Hold WRAP BEAT across lp >= 0.48 (>= 1 beat while Shot 02 card remains cleanly centered in sticky frame)
    const wrapAssemble = easeOutCubic((lp - 0.42) / 0.14);
    const inWrapHold = lp >= 0.48;
    const tetherClipped = lp >= 0.52;

    const blocks: BlockRuntimeState[] = STEP_BLOCKS.map((spec, idx) => {
      if (idx === 0) {
        const bx = lerp(-0.34, DIORAMA_BLOCK_REST_POS[0][0], moveToSlotT);
        const by = lerp(0.06, planY, moveToSlotT);
        const bz = lerp(0.06, DIORAMA_BLOCK_REST_POS[0][1], moveToSlotT);
        const bScale = lerp(0.86, 0.6, moveToSlotT);
        const isPinned = lp >= 0.62;
        const pinBurst = isPinned ? clamp01((lp - 0.62) / 0.12) : 0;
        return {
          visible: !inAnatomy || anatomyExplode < 0.04,
          position: [bx, by, bz],
          scale: bScale,
          foldY: 1,
          skin: isPinned ? "pinned" : "planned",
          runProgress: 0,
          restoreProgress: 1,
          cloudLift: 0,
          showSnapTag: false,
          showModelBadge: false,
          vfxBurst: pinBurst,
        };
      }

      // Blocks 2..5 fold up sequentially in dependency order after Anatomy Beat
      const foldStart = 0.30 + (idx - 1) * 0.055;
      const foldT = easeOutCubic((lp - foldStart) / 0.12);
      const pinStart = 0.63 + idx * 0.025;
      const isPinned = lp >= pinStart;
      return {
        visible: foldT > 0.02,
        position: [DIORAMA_BLOCK_REST_POS[idx][0], planY, DIORAMA_BLOCK_REST_POS[idx][1]],
        scale: 0.6,
        foldY: Math.max(0.06, foldT),
        skin: isPinned ? "pinned" : "planned",
        runProgress: 0,
        restoreProgress: 1,
        cloudLift: 0,
        showSnapTag: false,
        showModelBadge: false,
        vfxBurst: isPinned ? clamp01((lp - pinStart) / 0.10) : 0,
      };
    });

    const visibleLabels = inAnatomy
      ? [...ANATOMY_LABELS]
      : inWrapHold
      ? ["AI agent", "harness", "plan", "snapshot", "verify", "restore"]
      : [...STEP_BLOCKS.map((b) => b.label), "disk untouched"];

    return {
      active: true,
      shotIndex,
      localProgress: lp,
      anatomy: { active: inAnatomy && anatomyExplode >= 0.04, explode: anatomyExplode, labelOpacity },
      planSheet: {
        visible: lp >= 0.27,
        y: planY,
        opacity: clamp01((lp - 0.27) / 0.12) * 0.72,
        showUntouchedNote: lp >= 0.40 && !inWrapHold,
      },
      cordsProgress,
      lane: { visible: inWrapHold, activeStation: null },
      blocks,
      flyingTag: { visible: false, label: "SNAP 01", position: [0, 0, 0], rotationZ: 0 },
      drawer: {
        visible: inWrapHold,
        position: [-0.94, 0, 0.48],
        activeTabIdx: 0,
        copyExtract: 0,
      },
      snapCopyTile: { visible: false, position: [0, 0, 0], rotation: [0, 0, 0], scale: 0.65 },
      fileTile: {
        visible: lp >= 0.28,
        position: [0.0, 0.0, 0.26],
        scale: 0.7,
        editProgress: 0,
        failed: false,
        restored: false,
      },
      verifyGate: {
        visible: inWrapHold,
        position: [1.14, 0.01, 0.1],
        gateState: "idle",
        stampBounce: 0,
      },
      externalSlip: { visible: false, position: [1.24, 0.01, 0.58] },
      copyArcBadge: { visible: false, position: [-0.34, 0.56, 0.64], progress: 0 },
      damagedTileDrop: { visible: false, position: [0.36, 0, 0.68], rotation: [0, 0, 0], scale: 0.62 },
      visibleLabels,
      harnessRig: {
        visible: wrapAssemble > 0.02,
        assemble: wrapAssemble,
        tetherClipped,
        tetherTaut: 0.24,
        spoolWind: 0,
        penRested: false,
        showAgentTag: lp >= 0.34,
        showHarnessTag: wrapAssemble >= 0.5,
        showWrapVerbs: inWrapHold,
      },
    };
  }

  if (shotIndex === 2) {
    // ── SHOT 03: SNAPSHOT (tags tie onto blocks -> slide into backups/harness_ts/, file tile duplicates into drawer)
  const settleT = easeOutCubic(lp / 0.25);
  const planY = lerp(0.46, 0.12, settleT);

  // 4 checkpoint cycles mapped onto lp [0..1]
  const activeTabIdx = Math.min(3, Math.floor(lp * 3.99));
  const cycleFrac = lp * 3.99 - activeTabIdx;

  // Map 3 real SNAP tags across the 4 checkpoint beats (beat 0->SNAP 01, beat 1->SNAP 02, beat 2/3->SNAP 03)
  const snapMap: { blockIdx: number; label: "SNAP 01" | "SNAP 02" | "SNAP 03" }[] = [
    { blockIdx: 0, label: "SNAP 01" },
    { blockIdx: 2, label: "SNAP 02" },
    { blockIdx: 4, label: "SNAP 03" },
    { blockIdx: 4, label: "SNAP 03" },
  ];
  const curSnap = snapMap[activeTabIdx];
  // Shift all 5 step blocks cleanly onto the rear shelf in Shot 03 so foreground DISK stays unobstructed
  const snapShelfPos: readonly [number, number][] = [
    [-0.96, -0.66],
    [0.0, -0.66],
    [0.96, -0.66],
    [0.64, -0.22],
    [-0.64, -0.22],
  ];
  const srcPos = snapShelfPos[curSnap.blockIdx];
  const drawerPos: [number, number, number] = [-0.84, 0.0, 0.46];
  const filePos: [number, number, number] = [0.84, 0.0, 0.46];

  // Tag ties on (0..0.30) then flies in parabolic arc into drawer (0.30..0.88)
  const flyU = easeInOutCubic((cycleFrac - 0.28) / 0.58);
  const tagX = lerp(srcPos[0] + 0.3, drawerPos[0], flyU);
  const tagY = lerp(planY + 0.18, 0.38, flyU) + Math.sin(flyU * Math.PI) * 0.42;
  const tagZ = lerp(srcPos[1] + 0.14, drawerPos[2], flyU);

  // Clean file copy lifts off FILE TILE and glides smoothly into drawer slot alongside SNAP tag
  const copyU = easeInOutCubic((cycleFrac - 0.18) / 0.72);
  const copyPos: [number, number, number] = [
    lerp(filePos[0], drawerPos[0] - 0.05, copyU),
    lerp(0.06, 0.36, copyU) + Math.sin(copyU * Math.PI) * 0.48,
    lerp(filePos[2], drawerPos[2] + 0.04, copyU),
  ];

  // Keep blocks parked on rear shelf cleanly clear of drawer + file tile
  const blocks: BlockRuntimeState[] = STEP_BLOCKS.map((_, idx) => ({
    visible: true,
    position: [
      snapShelfPos[idx][0],
      planY,
      snapShelfPos[idx][1],
    ],
    scale: 0.58,
    foldY: 1,
    skin: "pinned",
    runProgress: 0,
    restoreProgress: 1,
    cloudLift: 0,
    showSnapTag: cycleFrac < 0.32 && idx === curSnap.blockIdx,
    showModelBadge: false,
    vfxBurst: cycleFrac < 0.28 && idx === curSnap.blockIdx ? clamp01(cycleFrac / 0.25) : 0,
  }));

  return {
    active: true,
    shotIndex,
    localProgress: lp,
    anatomy: { active: false, explode: 0, labelOpacity: 0 },
    planSheet: {
      visible: settleT < 0.92,
      y: planY,
      opacity: (1 - settleT) * 0.55,
      showUntouchedNote: false,
    },
    cordsProgress: 1,
    lane: { visible: true, activeStation: "SNAPSHOT" },
    blocks,
    flyingTag: {
      visible: cycleFrac >= 0.26 && cycleFrac < 0.94,
      label: curSnap.label,
      position: [tagX, tagY, tagZ],
      rotationZ: Math.sin(flyU * Math.PI) * 0.28,
    },
    drawer: {
      visible: true,
      position: drawerPos,
      activeTabIdx,
      copyExtract: 0,
    },
    snapCopyTile: {
      visible: copyU > 0.02 && copyU < 0.98,
      position: copyPos,
      rotation: [-Math.sin(copyU * Math.PI) * 0.25, lerp(0, -0.15, copyU), Math.sin(copyU * Math.PI) * 0.16],
      scale: lerp(0.68, 0.44, copyU),
    },
    fileTile: {
      visible: true,
      position: filePos,
      scale: 0.68,
      editProgress: 0,
      failed: false,
      restored: false,
    },
    verifyGate: { visible: false, position: [1.04, 0.01, 0.02], gateState: "idle", stampBounce: 0 },
    externalSlip: { visible: false, position: [1.24, 0.01, 0.58] },
    copyArcBadge: { visible: false, position: [-0.34, 0.56, 0.64], progress: 0 },
    damagedTileDrop: { visible: false, position: [0.36, 0, 0.68], rotation: [0, 0, 0], scale: 0.62 },
    visibleLabels: [
      "SNAPSHOT",
      "backups/harness_ts/",
      `0${activeTabIdx + 1}`,
      curSnap.label,
      FILE_TILE_DATA.filename,
    ],
    harnessRig: {
      visible: true,
      assemble: 1,
      tetherClipped: true,
      tetherTaut: 0.22,
      spoolWind: 0,
      penRested: false,
      showAgentTag: false,
      showHarnessTag: false,
      showWrapVerbs: false,
    },
  };
  }

  // ── SHOT 04: RUN (LOCAL grounded vs CLOUD lifted on 3 strings, pen edits src/calc.py, 3 of 5 pass VERIFY gate)
  if (shotIndex === 3) {
  const runSlots: readonly [number, number][] = [
    [-0.96, -0.54], // 1. Inspect (local)
    [-0.12, -0.54], // 2. Plan DAG (cloud)
    [0.72, -0.54], // 3. Edit file (cloud)
    [0.44, 0.08], // 4. Verify (local, queued before gate)
    [-0.32, 0.08], // 5. Run checks (local, queued)
  ];

  // Sequential pass windows for first 3 blocks; block 4 begins running near end (0.84..1.0)
  const stepWindows: readonly [number, number][] = [
    [0.02, 0.24],
    [0.26, 0.50],
    [0.52, 0.80],
    [0.84, 1.15],
    [1.10, 1.30],
  ];

  const cloudLiftAmt = easeOutCubic(lp / 0.24) * 0.36;

  // Verify gate opens ("pass") + black tick whenever steps 1, 2, or 3 finish passing VERIFY
  const inPassWindow =
    (lp >= 0.16 && lp <= 0.27) ||
    (lp >= 0.42 && lp <= 0.53) ||
    (lp >= 0.72 && lp <= 0.88);
  const gateState: "idle" | "pass" | "fail" = inPassWindow ? "pass" : "idle";

  const blocks: BlockRuntimeState[] = STEP_BLOCKS.map((spec, idx) => {
    const [wStart, wEnd] = stepWindows[idx];
    const isCloud = spec.route === "cloud";
    const liftY = isCloud ? cloudLiftAmt : 0;

    let skin: BlockStateSkin = "planned";
    let runProg = 0;
    let burst = 0;

    if (idx < 3) {
      if (lp >= wEnd) {
        skin = "verified";
        runProg = 1;
        burst = clamp01((lp - wEnd) / 0.12);
      } else if (lp >= wStart) {
        skin = "running";
        runProg = clamp01((lp - wStart) / Math.max(0.01, wEnd - wStart));
      }
    } else if (idx === 3 && lp >= 0.84) {
      skin = "running";
      runProg = clamp01((lp - 0.84) / 0.3);
    }

    // Gentle lane forward advance along X as Block 4 approaches VERIFY
    const advanceX =
      idx === 3 && lp >= 0.84 ? lerp(0, 0.14, clamp01((lp - 0.84) / 0.16)) : 0;

    return {
      visible: true,
      position: [runSlots[idx][0] + advanceX, 0.02, runSlots[idx][1]],
      scale: 0.6,
      foldY: 1,
      skin,
      runProgress: runProg,
      restoreProgress: 1,
      cloudLift: liftY,
      showSnapTag: false,
      showModelBadge: idx === 0 || idx === 1 || idx === 2 || idx === 3,
      vfxBurst: burst,
    };
  });

  // Pen writes the real edit onto src/calc.py while Block 3 ("3. Edit file") executes
  const editProgress = clamp01((lp - 0.50) / 0.28);

  const activeStepIdx = lp < 0.26 ? 0 : lp < 0.52 ? 1 : lp < 0.84 ? 2 : 3;

  return {
    active: true,
    shotIndex,
    localProgress: lp,
    anatomy: { active: false, explode: 0, labelOpacity: 0 },
    planSheet: { visible: false, y: 0.12, opacity: 0, showUntouchedNote: false },
    cordsProgress: 1,
    lane: { visible: true, activeStation: "RUN" },
    blocks,
    flyingTag: { visible: false, label: "SNAP 03", position: [0, 0, 0], rotationZ: 0 },
    drawer: {
      visible: true,
      position: [-1.04, 0.0, 0.62],
      activeTabIdx: 3,
      copyExtract: 0,
    },
    snapCopyTile: { visible: false, position: [0, 0, 0], rotation: [0, 0, 0], scale: 0.6 },
    fileTile: {
      visible: true,
      position: [0.42, 0.0, 0.68],
      scale: 0.62,
      editProgress,
      failed: false,
      restored: false,
    },
    verifyGate: {
      visible: true,
      position: [1.14, 0.01, 0.1],
      gateState,
      stampBounce: 0,
    },
    externalSlip: { visible: false, position: [1.24, 0.01, 0.58] },
    copyArcBadge: { visible: false, position: [-0.34, 0.56, 0.64], progress: 0 },
    damagedTileDrop: { visible: false, position: [0.36, 0, 0.68], rotation: [0, 0, 0], scale: 0.62 },
    visibleLabels: [
      "RUN",
      "VERIFY",
      "local",
      "cloud",
      FILE_TILE_DATA.filename,
      STEP_BLOCKS[activeStepIdx].label,
    ],
    harnessRig: {
      visible: true,
      assemble: 1,
      tetherClipped: true,
      tetherTaut: 0.28,
      spoolWind: 0,
      penRested: false,
      showAgentTag: false,
      showHarnessTag: false,
      showWrapVerbs: false,
    },
  };
  }

  // Shared desk coordinates matching end of Shot 04 for continuous object identity across Shots 05 & 06
  const activeRunSlots: readonly [number, number][] = [
    [-0.96, -0.54], // 1. Inspect (local, verified)
    [-0.12, -0.54], // 2. Plan DAG (cloud, verified)
    [0.72, -0.54], // 3. Edit file (cloud, verified)
    [0.58, 0.08], // 4. Verify (local, fails in Shot 05 -> restored in Shot 06)
    [-0.32, 0.08], // 5. Run checks (local, stays planned/pending)
  ];
  const drawerPos: [number, number, number] = [-1.04, 0.0, 0.62];
  const tilePos: [number, number, number] = [0.42, 0.0, 0.68];
  const extSlipPos: [number, number, number] = [1.24, 0.01, 0.58];

  // ── SHOT 05: FAILURE (Smash cut — Step 4 fails VerifyGate, REJECTED stamp slams, src/calc.py line 2 struck)
  if (shotIndex === 4) {
    const cloudLiftEnd = lerp(0.36, 0.24, clamp01(lp * 2.2));
    const failBurst = clamp01((lp - 0.05) / 0.22);
    const stampBounce =
      lp < 0.08
        ? 0
        : Math.abs(Math.sin(clamp01((lp - 0.08) / 0.48) * Math.PI * 1.5)) * (1 - clamp01((lp - 0.52) / 0.2));

    const blocks: BlockRuntimeState[] = STEP_BLOCKS.map((spec, idx) => {
      const isCloud = spec.route === "cloud";
      let skin: BlockStateSkin = "planned";
      let burst = 0;
      if (idx < 3) skin = "verified";
      else if (idx === 3) {
        skin = "failed";
        burst = failBurst;
      }
      return {
        visible: true,
        position: [activeRunSlots[idx][0], 0.02, activeRunSlots[idx][1]],
        scale: 0.6,
        foldY: 1,
        skin,
        runProgress: idx < 4 ? 1 : 0,
        restoreProgress: 1,
        cloudLift: isCloud ? cloudLiftEnd : 0,
        showSnapTag: false,
        showModelBadge: idx < 4,
        vfxBurst: burst,
      };
    });

    return {
      active: true,
      shotIndex,
      localProgress: lp,
      anatomy: { active: false, explode: 0, labelOpacity: 0 },
      planSheet: { visible: false, y: 0.12, opacity: 0, showUntouchedNote: false },
      cordsProgress: 1,
      lane: { visible: true, activeStation: "VERIFY" },
      blocks,
      flyingTag: { visible: false, label: "SNAP 03", position: [0, 0, 0], rotationZ: 0 },
      drawer: { visible: true, position: drawerPos, activeTabIdx: 2, copyExtract: 0 },
      snapCopyTile: { visible: false, position: [0, 0, 0], rotation: [0, 0, 0], scale: 0.6 },
      fileTile: {
        visible: true,
        position: tilePos,
        scale: 0.62,
        editProgress: 1,
        failed: true,
        restored: false,
      },
      verifyGate: {
        visible: true,
        position: [1.14, 0.01, 0.1],
        gateState: "fail",
        stampBounce,
      },
      externalSlip: { visible: true, position: extSlipPos },
      copyArcBadge: { visible: false, position: [-0.34, 0.56, 0.64], progress: 0 },
      damagedTileDrop: { visible: false, position: tilePos, rotation: [0, 0, 0], scale: 0.62 },
      visibleLabels: [
        "VERIFY",
        "REJECTED",
        FILE_TILE_DATA.filename,
        FILE_TILE_DATA.failAnnotation,
        STEP_BLOCKS[3].label,
        STEP_BLOCKS[4].label,
      ],
      harnessRig: {
        visible: true,
        assemble: 1,
        tetherClipped: true,
        tetherTaut: 1.0,
        spoolWind: 0,
        penRested: false,
        showAgentTag: false,
        showHarnessTag: false,
        showWrapVerbs: false,
      },
    };
  }

  // ── SHOT 06: REWIND (s in [0..1] purely reversible: BROKEN -> TEAR OUT -> RETRIEVE copy2() -> RESTORED -> SETTLE)
  const beat = getRewindBeat(lp);
  const s = beat.s;

  const tearU = clamp01((s - 0.15) / 0.21);
  const retU = clamp01((s - 0.35) / 0.30);
  const resU = clamp01((s - 0.65) / 0.20);

  const cloudLiftRewind = 0.22;

  let block4Skin: BlockStateSkin = "failed";
  if (s >= 0.65) block4Skin = "restored";
  else if (s >= 0.28) block4Skin = "planned";

  const gateStateRewind: "idle" | "pass" | "fail" =
    s < 0.24 ? "fail" : s >= 0.70 ? "pass" : "idle";

  const showDamagedDrop = s >= 0.15 && s < 0.38;
  const damagedDropPos: [number, number, number] = [
    tilePos[0] + tearU * 0.72,
    0.12 * Math.sin(tearU * Math.PI) - tearU * 0.18,
    tilePos[2] + tearU * 0.54,
  ];
  const damagedDropRot: [number, number, number] = [
    tearU * 0.38,
    -tearU * 0.32,
    -tearU * 0.58,
  ];
  const damagedDropScale = lerp(0.62, 0.08, tearU);

  const copyExtracting = s >= 0.35 && retU < 0.96;
  const copyPos: [number, number, number] = [
    lerp(drawerPos[0] + 0.06, tilePos[0], easeInOutCubic(retU)),
    lerp(0.28, tilePos[1], easeInOutCubic(retU)) + Math.sin(retU * Math.PI) * 0.54,
    lerp(drawerPos[2], tilePos[2], easeInOutCubic(retU)),
  ];
  const copyRot: [number, number, number] = [
    0.14 * Math.sin(retU * Math.PI),
    lerp(-0.18, 0, easeInOutCubic(retU)),
    -0.18 * Math.sin(retU * Math.PI),
  ];

  // Clean restored FileTile appears before 0.15 as broken, hides while torn out / copying (0.15..0.635), then lands restored
  const fileTileVisible = s < 0.15 || retU >= 0.96;
  const fileTileFailed = s < 0.15;
  const fileTileRestored = s >= 0.63;

  const blocks: BlockRuntimeState[] = STEP_BLOCKS.map((spec, idx) => {
    const isCloud = spec.route === "cloud";
    let skin: BlockStateSkin = "planned";
    let burst = 0;
    let restoreProg = 1;
    if (idx < 3) {
      skin = "verified";
    } else if (idx === 3) {
      skin = block4Skin;
      restoreProg = block4Skin === "restored" ? resU : 1;
      burst = block4Skin === "restored" ? clamp01((s - 0.72) / 0.16) : 0;
    }
    return {
      visible: true,
      position: [activeRunSlots[idx][0], 0.02, activeRunSlots[idx][1]],
      scale: 0.6,
      foldY: 1,
      skin,
      runProgress: idx < 3 || block4Skin === "restored" ? 1 : 0,
      restoreProgress: restoreProg,
      cloudLift: isCloud ? cloudLiftRewind : 0,
      showSnapTag: false,
      showModelBadge: idx < 4,
      vfxBurst: burst,
    };
  });

  const rewindLabels =
    s < 0.15
      ? [
          "VERIFY",
          "REJECTED",
          FILE_TILE_DATA.filename,
          FILE_TILE_DATA.failAnnotation,
          STEP_BLOCKS[3].label,
          EXTERNAL_SLIP_DATA.stamp,
        ]
      : s < 0.35
      ? [
          "RESTORE",
          DRAWER_DATA.label,
          FILE_TILE_DATA.filename,
          FILE_TILE_DATA.failAnnotation,
          EXTERNAL_SLIP_DATA.title,
          EXTERNAL_SLIP_DATA.stamp,
        ]
      : s < 0.65
      ? [
          "RESTORE",
          DRAWER_DATA.copyArcLabel,
          DRAWER_DATA.label,
          FILE_TILE_DATA.filename,
          EXTERNAL_SLIP_DATA.title,
          EXTERNAL_SLIP_DATA.stamp,
        ]
      : [
          "RESTORE",
          "RESTORED",
          DRAWER_DATA.label,
          FILE_TILE_DATA.filename,
          EXTERNAL_SLIP_DATA.title,
          EXTERNAL_SLIP_DATA.stamp,
        ];

  return {
    active: true,
    shotIndex,
    localProgress: lp,
    anatomy: { active: false, explode: 0, labelOpacity: 0 },
    planSheet: { visible: false, y: 0.12, opacity: 0, showUntouchedNote: false },
    cordsProgress: 1,
    lane: { visible: true, activeStation: s < 0.15 ? "VERIFY" : "RESTORE" },
    blocks,
    flyingTag: { visible: false, label: "SNAP 03", position: [0, 0, 0], rotationZ: 0 },
    drawer: {
      visible: true,
      position: drawerPos,
      activeTabIdx: 2,
      copyExtract: s >= 0.35 && s < 0.68 ? Math.sin(retU * Math.PI) : 0,
    },
    snapCopyTile: {
      visible: copyExtracting,
      position: copyPos,
      rotation: copyRot,
      scale: lerp(0.46, 0.62, easeInOutCubic(retU)),
    },
    fileTile: {
      visible: fileTileVisible,
      position: tilePos,
      scale: 0.62,
      editProgress: 1,
      failed: fileTileFailed,
      restored: fileTileRestored,
    },
    verifyGate: {
      visible: true,
      position: [1.14, 0.01, 0.1],
      gateState: gateStateRewind,
      stampBounce: s < 0.15 ? 0.12 : 0,
    },
    externalSlip: { visible: true, position: extSlipPos },
    copyArcBadge: {
      visible: s >= 0.35 && s <= 0.84,
      position: [-0.34, 0.56, 0.64],
      progress: s >= 0.35 ? Math.min(1, retU * 1.25) : 0,
    },
    damagedTileDrop: {
      visible: showDamagedDrop,
      position: damagedDropPos,
      rotation: damagedDropRot,
      scale: damagedDropScale,
    },
    visibleLabels: rewindLabels,
    harnessRig: {
      visible: true,
      assemble: 1,
      tetherClipped: s < 0.78,
      tetherTaut: s < 0.18 ? 1.0 : 1 - clamp01((s - 0.18) / 0.45) * 0.7,
      spoolWind: s >= 0.20 ? clamp01((s - 0.20) / 0.58) : 0,
      penRested: s >= 0.68,
      showAgentTag: false,
      showHarnessTag: false,
      showWrapVerbs: false,
    },
  };
}

