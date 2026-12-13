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
  cameraStart: [number, number, number];
  cameraEnd: [number, number, number];
  targetStart: [number, number, number];
  targetEnd: [number, number, number];
  fovStart: number;
  fovEnd: number;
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
    cameraMoveLabel: "WIDE LOCK — ESTABLISH",
    cameraStart: [0.34, 5.28, 1.16],
    cameraEnd: [1.2, 3.2, 5.2],
    targetStart: [0.3, 0.02, 0.05],
    targetEnd: [0.1, 0.15, 0],
    fovStart: 38,
    fovEnd: 37,
    ease: "outCubic",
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
    cameraMoveLabel: "TILT DOWN +32 DEG",
    cameraStart: [1.2, 3.2, 5.2],
    cameraEnd: [0.0, 5.4, 2.3],
    targetStart: [0.1, 0.15, 0],
    targetEnd: [0.0, 0.2, 0.0],
    fovStart: 37,
    fovEnd: 34,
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
    cameraMoveLabel: "PUSH IN 2s",
    cameraStart: [0.0, 5.4, 2.3],
    cameraEnd: [-2.1, 2.3, 3.2],
    targetStart: [0.0, 0.2, 0.0],
    targetEnd: [-0.85, 0.35, -0.2],
    fovStart: 34,
    fovEnd: 32,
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
    cameraMoveLabel: "TRACK RIGHT + LIFT",
    cameraStart: [-2.1, 2.3, 3.2],
    cameraEnd: [1.9, 2.4, 3.8],
    targetStart: [-0.85, 0.35, -0.2],
    targetEnd: [0.25, 0.55, 0.0],
    fovStart: 32,
    fovEnd: 36,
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
    cameraMoveLabel: "SMASH CUT (2F SHAKE)",
    cameraStart: [1.9, 2.4, 3.8],
    cameraEnd: [0.85, 2.0, 2.35],
    targetStart: [0.25, 0.55, 0.0],
    targetEnd: [0.65, 0.35, 0.15],
    fovStart: 36,
    fovEnd: 30,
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
    cameraMoveLabel: "DOLLY BACK 3s",
    cameraStart: [0.85, 2.0, 2.35],
    cameraEnd: [0.4, 3.8, 5.4],
    targetStart: [0.65, 0.35, 0.15],
    targetEnd: [0.0, 0.25, 0.0],
    fovStart: 30,
    fovEnd: 38,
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
    cameraMoveLabel: "OVERHEAD FAN OUT",
    cameraStart: [0.4, 3.8, 5.4],
    cameraEnd: [0.0, 6.2, 2.8],
    targetStart: [0.0, 0.25, 0.0],
    targetEnd: [0.0, 0.1, 0.1],
    fovStart: 38,
    fovEnd: 40,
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
    cameraMoveLabel: "SETTLE DESK — CREDITS",
    cameraStart: [0.0, 6.2, 2.8],
    cameraEnd: [0.8, 3.9, 5.6],
    targetStart: [0.0, 0.1, 0.1],
    targetEnd: [0.0, 0.1, 0.0],
    fovStart: 40,
    fovEnd: 36,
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

export function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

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
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  fov: number;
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

  const cameraPos = lerpVec3(shot.cameraStart, shot.cameraEnd, easedProgress);
  const cameraTarget = lerpVec3(shot.targetStart, shot.targetEnd, easedProgress);
  const fov = lerpNum(shot.fovStart, shot.fovEnd, easedProgress);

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
    cameraPos,
    cameraTarget,
    fov,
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
