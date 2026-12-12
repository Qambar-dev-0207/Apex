"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

interface LoopStage {
  step: string;
  id: string;
  title: string;
  role: string;
  description: string;
  detail: string;
}

const LOOP_STAGES: LoopStage[] = [
  {
    step: "01",
    id: "observe",
    title: "Observe",
    role: "Tool output & vitals",
    description: "Captures subprocess stdout, stderr, exit codes, and hardware vitals before and after tool calls.",
    detail: "Streams return codes and file diffs directly into the active AgentHarness turn log.",
  },
  {
    step: "02",
    id: "act",
    title: "Act",
    role: "Guarded file & shell dispatch",
    description: "Applies edits inside project root while blocking .git/, .env, id_rsa, and .ssh/ paths.",
    detail: "Saves a copy of each target file into backups/harness_<timestamp>/ prior to first write.",
  },
  {
    step: "03",
    id: "verify",
    title: "Verify",
    role: "Deterministic & LLM gates",
    description: "Validates multi_edit match uniqueness, runs test assertions, and surfaces Socratic checks.",
    detail: "Combines deterministic schema/subprocess checks with an optional LLM critique pass.",
  },
  {
    step: "04",
    id: "recover",
    title: "Recover",
    role: "harness.rollback()",
    description: "Restores snapshotted local files bit-for-bit when an edit batch or verification check fails.",
    detail: "Prevents partial file writes from leaving the working tree in a broken intermediate state.",
  },
  {
    step: "05",
    id: "continue",
    title: "Continue",
    role: "Re-read & retry",
    description: "Feeds the exact mismatch or test trace back to the agent so the next attempt uses fresh file state.",
    detail: "Aborts safely after max_iterations instead of looping indefinitely on failing edits.",
  },
];

export default function EvolutionSection() {
  const [selectedStage, setSelectedStage] = useState<number>(3);
  const current = LOOP_STAGES[selectedStage];

  return (
    <section
      id="evolution"
      className="w-full bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
      aria-label="Recovery and Verifier Scope"
    >
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)]">
        {/* Header */}
        <div className="p-6 sm:p-8 lg:p-10 border-b border-[rgba(238,240,245,0.09)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-[680px]">
            <div className="font-code text-[12px] text-[#848D9C] mb-2">
              <span className="text-[#FF5A26]">08</span> · Recovery &amp; verifier boundaries
            </div>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#EEF0F5] tracking-[-0.02em]">
              Snapshot-gated rollback with explicit failure boundaries
            </h2>
          </div>
          <p className="text-[14px] text-[#A8B0BE] max-w-[440px]">
            Rollback recovers from detected edit and test failures. Here is how verification works and exactly what snapshots can and cannot undo.
          </p>
        </div>

        {/* 5-Stage Loop Tabs */}
        <div
          className="grid grid-cols-2 sm:grid-cols-5 border-b border-[rgba(238,240,245,0.09)] divide-y sm:divide-y-0 sm:divide-x divide-[rgba(238,240,245,0.09)]"
          role="tablist"
          aria-label="Recovery loop stages"
        >
          {LOOP_STAGES.map((stg, idx) => {
            const isSelected = selectedStage === idx;
            return (
              <button
                key={stg.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedStage(idx)}
                className={`p-5 text-left transition-colors duration-150 cursor-pointer ${
                  isSelected ? "bg-[#171A20]" : "bg-[#0A0B0D] hover:bg-[#101216]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className={`font-code text-[12px] ${isSelected ? "text-[#FF5A26]" : "text-[#848D9C]"}`}>
                    {stg.step}
                  </span>
                  {stg.id === "recover" && (
                    <span className="font-code text-[11px] text-[#FF6E40]">Core</span>
                  )}
                </div>
                <div className="text-[15px] font-medium text-[#EEF0F5]">{stg.title}</div>
                <div className="text-[12px] text-[#848D9C] mt-0.5">{stg.role}</div>
              </button>
            );
          })}
        </div>

        {/* Selected Stage Summary */}
        <div className="p-6 sm:p-8 bg-[#101216] border-b border-[rgba(238,240,245,0.09)] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="font-code text-[12px] text-[#FF5A26] mb-1">
              Step {current.step} · {current.title}
            </div>
            <p className="text-[15px] text-[#EEF0F5] font-medium mb-1">{current.description}</p>
            <p className="text-[13px] text-[#A8B0BE]">{current.detail}</p>
          </div>
          <code className="font-code text-[12px] px-3 py-2 rounded-lg bg-[#0A0B0D] border border-[rgba(238,240,245,0.09)] text-[#A8B0BE] shrink-0">
            src/core/harness.py · rollback()
          </code>
        </div>

        {/* Explicit Verifier Definition + Rollback Scope */}
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[rgba(238,240,245,0.09)]">
          <div className="p-6 sm:p-8 bg-[#0A0B0D]">
            <div className="flex items-center gap-2 text-[15px] font-medium text-[#EEF0F5] mb-3">
              <CheckCircle2 size={16} strokeWidth={1.5} className="text-[#4CC38A]" aria-hidden="true" />
              <span>How the verifier actually checks work</span>
            </div>
            <ul className="space-y-2.5 text-[13px] text-[#A8B0BE] leading-[1.6]">
              <li>
                <strong className="text-[#EEF0F5] font-medium">Deterministic edit guards:</strong>{" "}
                <code className="font-code text-[#EEF0F5]">multi_edit</code> validates every target string before writing; <code className="font-code text-[#EEF0F5]">edit</code> aborts if <code className="font-code text-[#EEF0F5]">old_string</code> matches multiple locations.
              </li>
              <li>
                <strong className="text-[#EEF0F5] font-medium">Path &amp; command checks:</strong>{" "}
                <code className="font-code text-[#EEF0F5]">BLOCKED_PATHS</code> rejects writes to <code className="font-code text-[#EEF0F5]">.git/</code>, <code className="font-code text-[#EEF0F5]">.env</code>, <code className="font-code text-[#EEF0F5]">id_rsa</code>, and <code className="font-code text-[#EEF0F5]">.ssh/</code>; subprocess tests check non-zero exit codes.
              </li>
              <li>
                <strong className="text-[#EEF0F5] font-medium">LLM Socratic critique:</strong>{" "}
                Pre-execution assumption checking (<code className="font-code text-[#EEF0F5]">GeniusMode</code> / <code className="font-code text-[#EEF0F5]">ThinkPartner</code>) is an LLM review pass (<code className="font-code text-[#EEF0F5]">gemini-3.8-flash</code> or fallback) — useful for catching blind spots, not formal verification.
              </li>
            </ul>
          </div>

          <div className="p-6 sm:p-8 bg-[#0A0B0D]">
            <div className="flex items-center gap-2 text-[15px] font-medium text-[#EEF0F5] mb-3">
              <AlertTriangle size={16} strokeWidth={1.5} className="text-[#E5A93C]" aria-hidden="true" />
              <span>Rollback scope &amp; known limits</span>
            </div>
            <ul className="space-y-2.5 text-[13px] text-[#A8B0BE] leading-[1.6]">
              <li>
                <strong className="text-[#EEF0F5] font-medium">Reversible:</strong>{" "}
                Local file edits, overwrites, and deletes performed through <code className="font-code text-[#EEF0F5]">AgentHarness</code> are snapshotted to <code className="font-code text-[#EEF0F5]">backups/harness_&lt;ts&gt;/</code> and restored bit-for-bit.
              </li>
              <li>
                <strong className="text-[#EEF0F5] font-medium">Not reversible by snapshots:</strong>{" "}
                External side effects such as outbound HTTP/API requests, emails, remote <code className="font-code text-[#EEF0F5]">git push</code>, or arbitrary shell mutations outside tracked files cannot be rolled back automatically.
              </li>
              <li>
                <strong className="text-[#EEF0F5] font-medium">Undetected errors:</strong>{" "}
                If a semantic bug passes unit assertions and LLM review, rollback will not trigger automatically.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
