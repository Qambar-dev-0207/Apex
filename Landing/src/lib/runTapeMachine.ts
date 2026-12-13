import { ApexFaceExpression } from "../components/ApexFace";

export type TapePhase =
  | "plan"
  | "snapshot"
  | "execute"
  | "failure"
  | "restore"
  | "replan";

export interface TapeNode {
  id: string;
  label: string;
  modelTag: string;
  snapshotId?: string;
  fileEdited?: string;
}

export const TAPE_NODES: TapeNode[] = [
  {
    id: "inspect",
    label: "1. Inspect",
    modelTag: "local: reflex",
    snapshotId: "SNAP 01",
    fileEdited: "src/calc.py (read)",
  },
  {
    id: "plan",
    label: "2. Plan DAG",
    modelTag: "cloud: gemini-3.8-flash",
    fileEdited: "plan.json",
  },
  {
    id: "edit",
    label: "3. Edit file",
    modelTag: "cloud: qwen/qwen3.8-27b",
    snapshotId: "SNAP 02",
    fileEdited: "src/calc.py (+3/-1)",
  },
  {
    id: "verify",
    label: "4. Verify",
    modelTag: "local: ast.parse",
    fileEdited: "src/calc.py (AST)",
  },
  {
    id: "tests",
    label: "5. Run checks",
    modelTag: "local: pytest",
    snapshotId: "SNAP 03",
    fileEdited: "tests/test_calc.py",
  },
  {
    id: "done",
    label: "6. Commit",
    modelTag: "local: harness.done",
    fileEdited: "calc.py verified",
  },
];

export interface TapeStepSnapshot {
  phase: TapePhase;
  label: string;
  caption: string;
  expression: ApexFaceExpression;
  /** Index of the injected failure node (0..5, defaults to 3 'verify') */
  failNodeIndex: number;
  /** 0..5 committed nodes in black ink */
  committedUpTo: number;
  /** File list reflecting exact filesystem state */
  filesChanged: { file: string; status: "committed" | "pending" | "reverted" | "failed" }[];
  /** True when the alternative re-planned arc draws above the failed node */
  replanned: boolean;
}

export const PHASE_ORDER: TapePhase[] = [
  "plan",
  "snapshot",
  "execute",
  "failure",
  "restore",
  "replan",
];

export function buildTapeSnapshot(
  phase: TapePhase,
  failNodeIndex = 3
): TapeStepSnapshot {
  const safeFail = Math.max(1, Math.min(TAPE_NODES.length - 1, failNodeIndex));
  const lastGoodIndex = Math.max(0, safeFail - 1);
  const failedNode = TAPE_NODES[safeFail];
  const goodSnap =
    TAPE_NODES[lastGoodIndex]?.snapshotId ||
    TAPE_NODES.slice(0, safeFail)
      .reverse()
      .find((n) => n.snapshotId)?.snapshotId ||
    "SNAP 01";

  switch (phase) {
    case "plan":
      return {
        phase,
        label: "a. Plan",
        caption: "Task compiles into dependency steps sketched in pencil.",
        expression: "thinking",
        failNodeIndex: safeFail,
        committedUpTo: -1,
        filesChanged: [
          { file: "src/calc.py", status: "pending" },
          { file: "tests/test_calc.py", status: "pending" },
        ],
        replanned: false,
      };
    case "snapshot":
      return {
        phase,
        label: "b. Snapshot",
        caption: `${goodSnap} saves clean pre-write copies to backups/harness_<ts>/.`,
        expression: "idle",
        failNodeIndex: safeFail,
        committedUpTo: 0,
        filesChanged: [
          { file: "backups/harness_ts/calc.py", status: "committed" },
          { file: "src/calc.py", status: "pending" },
        ],
        replanned: false,
      };
    case "execute":
      return {
        phase,
        label: "c. Execute + verify",
        caption: `Routing steps across local reflex and cloud coding brain up to ${TAPE_NODES[lastGoodIndex].label}.`,
        expression: "verifying",
        failNodeIndex: safeFail,
        committedUpTo: lastGoodIndex,
        filesChanged: [
          { file: "backups/harness_ts/calc.py", status: "committed" },
          { file: "src/calc.py (edit queued)", status: "committed" },
          { file: `${failedNode.fileEdited || "step output"}`, status: "pending" },
        ],
        replanned: false,
      };
    case "failure":
      return {
        phase,
        label: "d. Failure caught",
        caption: `${failedNode.label} failed check — done() blocked before exit.`,
        expression: "failed",
        failNodeIndex: safeFail,
        committedUpTo: lastGoodIndex,
        filesChanged: [
          { file: "backups/harness_ts/calc.py", status: "committed" },
          { file: `${failedNode.fileEdited || "src/calc.py"} [FAIL]`, status: "failed" },
        ],
        replanned: false,
      };
    case "restore":
      return {
        phase,
        label: "e. Restore rewind",
        caption: `harness.rollback() rewinds post-${goodSnap} edits line by line.`,
        expression: "restored",
        failNodeIndex: safeFail,
        committedUpTo: Math.max(0, lastGoodIndex - 1),
        filesChanged: [
          { file: "src/calc.py -> restored from snapshot", status: "reverted" },
          { file: "tests/test_calc.py -> unchanged", status: "reverted" },
        ],
        replanned: false,
      };
    case "replan":
      return {
        phase,
        label: "f. Re-plan & commit",
        caption: "Alternate safe path retries edit, passes ast.parse(), and commits.",
        expression: "restored",
        failNodeIndex: safeFail,
        committedUpTo: TAPE_NODES.length - 1,
        filesChanged: [
          { file: "src/calc.py (verified AST)", status: "committed" },
          { file: "tests/test_calc.py (pass)", status: "committed" },
        ],
        replanned: true,
      };
  }
}
