import {
  ShotFraming,
  interpolateFraming,
  lerpScalar,
} from "./cameraFraming";

export type ShotEaseName = "linear" | "outCubic" | "inOutCubic" | "outExpo";

export type InkSemanticState = "planned" | "committed" | "failed" | "restored";

export type ShotStagePlacement = "left" | "right" | "center" | "top";

export interface ShotSpec {
  index: number;
  id: string;
  code: string;
  title: string;
  vh: number;
  stage: ShotStagePlacement;
  start: number;
  end: number;
  navId?: string;
  navLabel?: string;
  cameraMoveLabel: string;
  framingStart: ShotFraming;
  framingEnd: ShotFraming;
  ease: ShotEaseName;
  semantic: InkSemanticState;
  headline: string;
  subline: string;
  marginNote: string;
  meta: string;
}

export const INSTALL_COMMAND =
  "git clone https://github.com/Qambar-dev-0207/Apex.git && cd Apex && pip install -r requirements.txt && python main.py --tui";

export const REPO_URL = "https://github.com/Qambar-dev-0207/Apex";

export const SHOT_NAV_ITEMS = [
  { label: "How it works", shotIndex: 1, href: "#shot-02" },
  { label: "Models & Data", shotIndex: 3, href: "#shot-04" },
  { label: "Recovery", shotIndex: 5, href: "#shot-06" },
  { label: "Evidence", shotIndex: 6, href: "#shot-07" },
  { label: "Get started", shotIndex: 7, href: "#shot-08" },
] as const;

export const TOTAL_RUNWAY_VH = 960;

type RawShotDef = Omit<ShotSpec, "index" | "start" | "end">;

const RAW_SHOTS: RawShotDef[] = [
  {
    id: "shot-01",
    code: "01",
    title: "COLD OPEN",
    vh: 100,
    stage: "right",
    cameraMoveLabel: "SLOW PUSH — ESTABLISH",
    framingStart: {
      target: [0, 0.02, 0],
      yaw: 0.04,
      pitch: 1.355,
      roll: 0,
      fov: 38,
      fillFraction: 0.56,
      mobileFillFraction: 0.88,
      viewOffsetX: -0.06,
      viewOffsetY: 0,
    },
    framingEnd: {
      target: [0, 0.04, 0],
      yaw: 0.24,
      pitch: 0.8,
      roll: 0,
      fov: 37,
      fillFraction: 0.5,
      mobileFillFraction: 0.86,
      viewOffsetX: 0.175,
      viewOffsetY: 0,
    },
    ease: "inOutCubic",
    semantic: "committed",
    headline: "Checks its work. Undoes its mistakes.",
    subline:
      "APEX plans a task as a graph, snapshots before edits, and restores clean files on failure.",
    marginNote: "shot 01 — blank desk establishes stack",
    meta: "LOCAL-FIRST PYTHON // 3.10+ // MIT",
  },
  {
    id: "shot-02",
    code: "02",
    title: "PLAN",
    vh: 120,
    stage: "right",
    navId: "how-it-works",
    navLabel: "How it works",
    cameraMoveLabel: "ORBIT + TILT TOP",
    framingStart: {
      target: [0, 0.04, 0],
      yaw: 0.24,
      pitch: 0.8,
      roll: 0,
      fov: 37,
      fillFraction: 0.5,
      mobileFillFraction: 0.86,
      viewOffsetX: 0.175,
      viewOffsetY: 0,
    },
    framingEnd: {
      target: [0, 0.06, 0],
      yaw: 0,
      pitch: 1.06,
      roll: 0,
      fov: 35,
      fillFraction: 0.51,
      mobileFillFraction: 0.88,
      viewOffsetX: 0.175,
      viewOffsetY: 0,
    },
    ease: "inOutCubic",
    semantic: "planned",
    headline: "Every goal compiles into a dependency graph.",
    subline:
      "Five ordered nodes lock before a single byte on disk is touched.",
    marginNote: "dashed pencil = planned / unverified",
    meta: "DAG PLANNER // 5 ORDERED NODES",
  },
  {
    id: "shot-03",
    code: "03",
    title: "SNAPSHOT",
    vh: 120,
    stage: "left",
    cameraMoveLabel: "ORBIT LEFT 2s",
    framingStart: {
      target: [0, 0.06, 0],
      yaw: 0,
      pitch: 1.06,
      roll: 0,
      fov: 35,
      fillFraction: 0.51,
      mobileFillFraction: 0.88,
      viewOffsetX: -0.195,
      viewOffsetY: 0,
    },
    framingEnd: {
      target: [0, 0.08, 0],
      yaw: -0.44,
      pitch: 0.66,
      roll: 0,
      fov: 34,
      fillFraction: 0.52,
      mobileFillFraction: 0.88,
      viewOffsetX: -0.195,
      viewOffsetY: 0,
    },
    ease: "outCubic",
    semantic: "committed",
    headline: "Snapshot first, edit second.",
    subline:
      "AgentHarness copies touched files to backups/harness_<ts>/ before mutating disk.",
    marginNote: "shutil.copy2() pre-write guard",
    meta: "BACKUPS/HARNESS_<TS>/ // PRE-WRITE COPY",
  },
  {
    id: "shot-04",
    code: "04",
    title: "RUN",
    vh: 120,
    stage: "right",
    navId: "models",
    navLabel: "Models & Data",
    cameraMoveLabel: "ORBIT RIGHT + TILT",
    framingStart: {
      target: [0, 0.08, 0],
      yaw: -0.44,
      pitch: 0.66,
      roll: 0,
      fov: 34,
      fillFraction: 0.52,
      mobileFillFraction: 0.88,
      viewOffsetX: 0.175,
      viewOffsetY: 0,
    },
    framingEnd: {
      target: [0, 0.1, 0],
      yaw: 0.42,
      pitch: 0.62,
      roll: 0,
      fov: 36,
      fillFraction: 0.5,
      mobileFillFraction: 0.86,
      viewOffsetX: 0.175,
      viewOffsetY: 0,
    },
    ease: "inOutCubic",
    semantic: "committed",
    headline: "Local tools run on disk. Cloud models tether above.",
    subline:
      "Router sends planning to Gemini and edits to Groq while checkpoints stay on your drive.",
    marginNote: "black solid = verified & committed",
    meta: "ROUTER // LOCAL DESK VS CLOUD TETHER",
  },
  {
    id: "shot-05",
    code: "05",
    title: "FAILURE",
    vh: 80,
    stage: "left",
    cameraMoveLabel: "PUNCH IN (2F SHAKE)",
    framingStart: {
      target: [0, 0.1, 0],
      yaw: 0.42,
      pitch: 0.62,
      roll: 0,
      fov: 36,
      fillFraction: 0.5,
      mobileFillFraction: 0.86,
      viewOffsetX: -0.195,
      viewOffsetY: 0,
      deliberateMove: true,
    },
    framingEnd: {
      target: [0.08, 0.08, 0.04],
      yaw: 0.26,
      pitch: 0.6,
      roll: -0.025,
      fov: 32,
      fillFraction: 0.5,
      mobileFillFraction: 0.88,
      viewOffsetX: -0.195,
      viewOffsetY: 0,
      deliberateMove: true,
    },
    ease: "outExpo",
    semantic: "failed",
    headline: "Verification fails. Commit blocked.",
    subline:
      "AgentHarness._verify() catches SyntaxError and locks done() before broken code persists.",
    marginNote: "_last_verify_failed=True // exit blocked",
    meta: "AST.PARSE + JSON.LOAD // EXIT LOCKED",
  },
  {
    id: "shot-06",
    code: "06",
    title: "REWIND",
    vh: 200,
    stage: "right",
    navId: "recovery",
    navLabel: "Recovery",
    cameraMoveLabel: "ORBIT BACK 3s",
    framingStart: {
      target: [0.08, 0.08, 0.04],
      yaw: 0.26,
      pitch: 0.6,
      roll: -0.025,
      fov: 32,
      fillFraction: 0.5,
      mobileFillFraction: 0.88,
      viewOffsetX: 0.175,
      viewOffsetY: 0,
    },
    framingEnd: {
      target: [0, 0.06, 0],
      yaw: 0.14,
      pitch: 0.82,
      roll: 0,
      fov: 37,
      fillFraction: 0.5,
      mobileFillFraction: 0.86,
      viewOffsetX: 0.175,
      viewOffsetY: 0,
    },
    ease: "inOutCubic",
    semantic: "restored",
    headline: "Scroll backward to restore the last clean file.",
    subline:
      "Torn edits drop out of frame while shutil.copy2() brings SNAP 03 back to the desk.",
    marginNote: "filesystem rollback only (no external API undo)",
    meta: "SHUTIL.COPY2 RESTORE // ROLLBACK GATE",
  },
  {
    id: "shot-07",
    code: "07",
    title: "EVIDENCE",
    vh: 120,
    stage: "right",
    navId: "evidence",
    navLabel: "Evidence",
    cameraMoveLabel: "ELEVATE — FAN OUT",
    framingStart: {
      target: [0, 0.06, 0],
      yaw: 0.14,
      pitch: 0.82,
      roll: 0,
      fov: 37,
      fillFraction: 0.5,
      mobileFillFraction: 0.86,
      viewOffsetX: 0.175,
      viewOffsetY: 0,
    },
    framingEnd: {
      target: [0, 0.04, 0],
      yaw: 0,
      pitch: 1.05,
      roll: 0,
      fov: 38,
      fillFraction: 0.48,
      mobileFillFraction: 0.85,
      viewOffsetX: 0.175,
      viewOffsetY: 0,
    },
    ease: "outCubic",
    semantic: "committed",
    headline: "Self-authored suite timings on Windows 11.",
    subline:
      "Every notebook sheet cites its exact sample count and caveats from docs/EVALUATIONS.md.",
    marginNote: "five measurements — zero synthetic logos",
    meta: "PYTHON 3.13 // SCRATCH/EVAL_RESULTS.JSON",
  },
  {
    id: "shot-08",
    code: "08",
    title: "END CARD",
    vh: 100,
    stage: "right",
    navId: "get-started",
    navLabel: "Get started",
    cameraMoveLabel: "ORBIT SETTLE — CREDITS",
    framingStart: {
      target: [0, 0.04, 0],
      yaw: 0,
      pitch: 1.05,
      roll: 0,
      fov: 38,
      fillFraction: 0.48,
      mobileFillFraction: 0.85,
      viewOffsetX: 0.175,
      viewOffsetY: 0,
    },
    framingEnd: {
      target: [0, 0.04, 0],
      yaw: 0.2,
      pitch: 0.68,
      roll: 0,
      fov: 36,
      fillFraction: 0.52,
      mobileFillFraction: 0.88,
      viewOffsetX: 0.175,
      viewOffsetY: 0,
    },
    ease: "outCubic",
    semantic: "committed",
    headline: "Run APEX locally.",
    subline:
      "Python 3.10+ required; Redis is optional and falls back automatically to local JSON.",
    marginNote: "clean desk — ready for TUI launch",
    meta: "END REEL // MIT LICENSE // PYTHON 3.10+",
  },
];

let cumulativeVh = 0;
export const SHOTS: ShotSpec[] = RAW_SHOTS.map((raw, index) => {
  const start = cumulativeVh / TOTAL_RUNWAY_VH;
  cumulativeVh += raw.vh;
  const end = cumulativeVh / TOTAL_RUNWAY_VH;
  return {
    ...raw,
    index,
    start,
    end,
  };
});

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function applyShotEase(t: number, ease: ShotEaseName): number {
  const x = clamp01(t);
  switch (ease) {
    case "linear":
      return x;
    case "outCubic":
      return 1 - Math.pow(1 - x, 3);
    case "inOutCubic":
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case "outExpo":
      return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
  }
}

export const lerpNum = lerpScalar;

export function lerpVec3(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [lerpNum(a[0], b[0], t), lerpNum(a[1], b[1], t), lerpNum(a[2], b[2], t)];
}

export interface EvaluatedShotState {
  progress: number;
  activeIndex: number;
  shot: ShotSpec;
  localProgress: number;
  easedProgress: number;
  framing: ShotFraming;
  subjectYawY: number;
  letterboxRatio: number;
  shakeOffset: [number, number, number];
}

export function getShotState(rawProgress: number): EvaluatedShotState {
  const progress = clamp01(rawProgress);

  let activeIndex = SHOTS.length - 1;
  for (let i = 0; i < SHOTS.length; i++) {
    if (progress < SHOTS[i].end || i === SHOTS.length - 1) {
      activeIndex = i;
      break;
    }
  }

  const shot = SHOTS[activeIndex];
  const span = Math.max(0.0001, shot.end - shot.start);
  const localProgress = clamp01((progress - shot.start) / span);
  const easedProgress = applyShotEase(localProgress, shot.ease);

  const framing = interpolateFraming(shot.framingStart, shot.framingEnd, easedProgress);
  const subjectYawY =
    activeIndex === 0
      ? lerpScalar(-0.1047, 0, clamp01((localProgress - 0.38) / 0.52))
      : 0;

  // Pure function letterbox for Shot 05 smash cut, opening cleanly in Shot 06
  let letterboxRatio = 0;
  if (activeIndex === 4) {
    letterboxRatio = clamp01(localProgress * 4.0);
  } else if (activeIndex === 5) {
    letterboxRatio = clamp01(1 - localProgress * 3.0);
  }

  // Deterministic 2-frame camera shake strictly keyed at the start of Shot 05 (p05 in [0, 0.14])
  const shakeOffset: [number, number, number] = [0, 0, 0];
  if (activeIndex === 4 && localProgress > 0.005 && localProgress < 0.15) {
    const decay = 1 - localProgress / 0.15;
    const wave = Math.sin(localProgress * 160);
    shakeOffset[0] = wave * 0.14 * decay;
    shakeOffset[1] = Math.cos(localProgress * 190) * 0.1 * decay;
  }

  return {
    progress,
    activeIndex,
    shot,
    localProgress,
    easedProgress,
    framing,
    subjectYawY,
    letterboxRatio,
    shakeOffset,
  };
}

/** Formats 0..1 scroll progress into 24fps film timecode (40s total reel). */
export function formatTimecode(progress: number): string {
  const p = clamp01(progress);
  const totalFrames = Math.round(p * 40 * 24);
  const frames = totalFrames % 24;
  const totalSeconds = Math.floor(totalFrames / 24);
  const secs = totalSeconds % 60;
  const mins = Math.floor(totalSeconds / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(mins)}:${pad(secs)}:${pad(frames)}`;
}

export const EVIDENCE_SHEETS = [
  {
    id: "pytest",
    metric: "470 / 473 pytest",
    caveat: "47 self-authored test files (10m 10s); 22/23 on local test_e2e_full_apex.py",
  },
  {
    id: "humaneval",
    metric: "5 / 5 HumanEval-Lite",
    caveat: "22 assertions in Python 3.13 subprocess; 5-task subset, not full 164-task suite",
  },
  {
    id: "chroma",
    metric: "1.0 Recall@3 / MRR",
    caveat: "ChromaDB 384-d ONNX over n=5 synthetic queries; zero external baseline",
  },
  {
    id: "compass",
    metric: "5.75 ms AST lookup",
    caveat: "CodeCompass symbol mean lookup (668.80 ms cold build, 5%–12% raw token ratio)",
  },
  {
    id: "reflex",
    metric: "0.003 ms reflex p95",
    caveat: "250 warm regex trials (44.67 ms cold mean); skips LLM on regex hits only",
  },
] as const;

export const REVERT_LINES = [
  "src/calc.py         [SyntaxError line 2 — VERIFY FAIL]",
  "AgentHarness.done() [REJECTED — _last_verify_failed=True]",
  "backups/harness_ts/ [RESTORING SNAPSHOT VIA shutil.copy2]",
  "src/calc.py         [def add(a, b): return a + b — RESTORED]",
] as const;
