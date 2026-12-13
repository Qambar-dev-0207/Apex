export interface EvidenceItem {
  id: string;
  sheetCode: string;
  sourceDoc: string;
  figure: string;
  label: string;
  metricFull: string;
  detail: string;
}

export const EVIDENCE_META = {
  headlinePrefix: "Self-authored suite timings on Windows",
  headlineVersion: "11",
  headlineSuffix: ".",
  subline: "Every notebook sheet cites its exact sample count and caveats",
  sourceDocLabel: "docs/EVALUATIONS.md",
  sourceDocPath: "/blob/main/docs/EVALUATIONS.md",
  listToggleLabel: "Read as a list",
} as const;

export const EVIDENCE_ITEMS: readonly EvidenceItem[] = [
  {
    id: "pytest",
    sheetCode: "EVAL 01",
    sourceDoc: "docs/EVALUATIONS.md",
    figure: "470 / 473",
    label: "pytest",
    metricFull: "470 / 473 pytest",
    detail: "47 self-authored test files (10m 10s); 22/23 on local test_e2e_full_apex.py",
  },
  {
    id: "humaneval",
    sheetCode: "EVAL 02",
    sourceDoc: "docs/EVALUATIONS.md",
    figure: "5 / 5",
    label: "HumanEval-Lite",
    metricFull: "5 / 5 HumanEval-Lite",
    detail: "22 assertions in Python 3.13 subprocess; 5-task subset, not full 164-task suite",
  },
  {
    id: "chroma",
    sheetCode: "EVAL 03",
    sourceDoc: "docs/EVALUATIONS.md",
    figure: "1.0",
    label: "Recall@3 / MRR",
    metricFull: "1.0 Recall@3 / MRR",
    detail: "ChromaDB 384-d ONNX over n=5 synthetic queries; zero external baseline",
  },
  {
    id: "compass",
    sheetCode: "EVAL 04",
    sourceDoc: "docs/EVALUATIONS.md",
    figure: "5.75 ms",
    label: "AST lookup",
    metricFull: "5.75 ms AST lookup",
    detail: "CodeCompass symbol mean lookup (668.80 ms cold build, 5%–12% raw token ratio)",
  },
  {
    id: "reflex",
    sheetCode: "EVAL 05",
    sourceDoc: "docs/EVALUATIONS.md",
    figure: "0.003 ms",
    label: "reflex p95",
    metricFull: "0.003 ms reflex p95",
    detail: "250 warm regex trials (44.67 ms cold mean); skips LLM on regex hits only",
  },
] as const;

/** Exact canonical strings printed on each 3D Evidence sheet (tested against DOM). */
export function getEvidenceSheetStrings(item: EvidenceItem): string[] {
  return [item.sheetCode, item.sourceDoc, item.figure, item.label, item.detail];
}
