"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import BenchmarkRadar3D from "./BenchmarkRadar3D";

interface EvalPillar {
  id: string;
  num: string;
  title: string;
  headline: string;
  scopeNote: string;
  metrics: { label: string; value: string; detail: string }[];
}

const EVAL_PILLARS: EvalPillar[] = [
  {
    id: "suite",
    num: "01",
    title: "Repository test suite",
    headline: "470 / 473 pytest checks passing across 47 test files",
    scopeNote: "Unit & integration test run (10m 10s total runtime); not an external generalization benchmark.",
    metrics: [
      { label: "Pytest collected", value: "473 tests", detail: "470 passed, 3 non-passing (99.37%)" },
      { label: "HumanEval-Lite sanity", value: "5 / 5 tasks", detail: "22 assertions in isolated subprocesses (n=5)" },
      { label: "Plan DAG validation", value: "23 / 23", detail: "test_plan_coercion.py acyclic dep checks" },
      { label: "Tool schemas verified", value: "22 + 35", detail: "22 DAG tools + 35 AgentHarness schemas" },
    ],
  },
  {
    id: "integrity",
    num: "02",
    title: "Sandbox & rollback checks",
    headline: "Atomic multi-edit rollback and blocked-path guards",
    scopeNote: "Verified against internal harness tests. Snapshots revert local files only; external network/shell side effects are out of scope.",
    metrics: [
      { label: "Atomic multi_edit", value: "SHA-256 parity", detail: "Bit-for-bit restore on partial chunk failure" },
      { label: "Blocked paths", value: ".env, .git/, .ssh/", detail: "Rejected in internal boundary test cases" },
      { label: "Duplicate match guard", value: "Rejected", detail: "Aborts edit() when old_string matches >1x" },
      { label: "Path traversal test", value: "../ blocked", detail: "Verified in AgentHarness boundary tests" },
    ],
  },
  {
    id: "retrieval",
    num: "03",
    title: "Retrieval & AST compression",
    headline: "Compact AST signatures and small-set vector recall",
    scopeNote: "ChromaDB Recall@3 and MRR measured on n=5 internal paraphrase queries; CodeCompass measured on the APEX repo.",
    metrics: [
      { label: "CodeCompass compression", value: "5%–12% size", detail: "8x–20x smaller than raw Python source" },
      { label: "CodeCompass lookup", value: "5.75 ms mean", detail: "668.80 ms cold build across full repo" },
      { label: "ChromaDB eval (n=5)", value: "1.00 Recall@3", detail: "MRR 1.00 across 5 simulated project memories" },
      { label: "Symbol recall (n=5)", value: "5 / 5 modules", detail: "AppLauncher, Reflex, Memory, Assembler, Harness" },
    ],
  },
  {
    id: "prefilter",
    num: "04",
    title: "Local pre-LLM latency",
    headline: "Sub-millisecond regex dispatch for direct local commands",
    scopeNote: "Measures local regex/hash matching only (250 trials). End-to-end LLM tasks depend on API round-trips (~0.3s–3.0s).",
    metrics: [
      { label: "Reflex regex skip", value: "0.003 ms p95", detail: "250 trials; bypasses LLM for matched patterns" },
      { label: "Reflex intent scout", value: "0.008 ms p95", detail: "100 warm trials via local embedding cache" },
      { label: "AppLauncher search", value: "1.08 ms mean", detail: "5.99 ms p95 across 6 exact/alias/typo cases" },
      { label: "File CRUD dispatch", value: "1.10–4.17 ms", detail: "Local AgentHarness write/view/edit/delete" },
    ],
  },
];

export default function EvalsSection() {
  const [selectedPillar, setSelectedPillar] = useState(0);
  const current = EVAL_PILLARS[selectedPillar];

  return (
    <section
      id="evals"
      className="w-full bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
      aria-label="Evaluations and Test Suite"
    >
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)]">
        {/* Header */}
        <div className="p-6 sm:p-8 lg:p-10 border-b border-[rgba(238,240,245,0.09)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-[680px]">
            <div className="font-code text-[12px] text-[#848D9C] mb-2">
              <span className="text-[#FF5A26]">10</span> · Benchmarks &amp; test suite
            </div>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#EEF0F5] tracking-[-0.02em]">
              Measured checks with stated sample sizes and baselines
            </h2>
          </div>

          <a
            href="https://github.com/Qambar-dev-0207/Apex/blob/main/docs/EVALUATIONS.md"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[13px] font-code text-[#EEF0F5] hover:text-[#FF6E40] transition-colors duration-150 shrink-0"
          >
            <span>Read docs/EVALUATIONS.md</span>
            <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
          </a>
        </div>

        {/* Selector Tabs + Details Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Pillar List */}
          <div
            className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[rgba(238,240,245,0.09)] divide-y divide-[rgba(238,240,245,0.09)]"
            role="tablist"
            aria-label="Evaluation categories"
          >
            {EVAL_PILLARS.map((pillar, idx) => {
              const isSelected = selectedPillar === idx;
              return (
                <button
                  key={pillar.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedPillar(idx)}
                  className={`w-full p-5 text-left transition-colors duration-150 cursor-pointer ${
                    isSelected ? "bg-[#171A20]" : "bg-[#0A0B0D] hover:bg-[#101216]"
                  }`}
                >
                  <div className={`font-code text-[12px] mb-1 ${isSelected ? "text-[#FF5A26]" : "text-[#848D9C]"}`}>
                    {pillar.num}
                  </div>
                  <div className="text-[15px] font-medium text-[#EEF0F5]">{pillar.title}</div>
                  <div className="text-[13px] text-[#848D9C] mt-1">{pillar.headline}</div>
                </button>
              );
            })}
          </div>

          {/* Right Metrics + Illustrative Radar */}
          <div className="lg:col-span-8 p-6 sm:p-8 bg-[#101216] flex flex-col justify-between gap-6">
            <div>
              <div className="mb-5">
                <h3 className="text-[18px] font-medium text-[#EEF0F5] mb-1">{current.headline}</h3>
                <p className="text-[13px] text-[#848D9C]">{current.scopeNote}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
                {current.metrics.map((m) => (
                  <div
                    key={m.label}
                    className="p-4 rounded-xl bg-[#0A0B0D] border border-[rgba(238,240,245,0.09)]"
                  >
                    <div className="text-[13px] text-[#848D9C] mb-1">{m.label}</div>
                    <div className="font-code text-[22px] font-medium text-[#EEF0F5] leading-tight mb-1">
                      {m.value}
                    </div>
                    <div className="text-[12px] text-[#A8B0BE]">{m.detail}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center pt-4 border-t border-[rgba(238,240,245,0.08)]">
              <div className="md:col-span-7 space-y-1.5">
                <div className="font-code text-[12px] text-[#EEF0F5]">
                  Host environment &amp; reproduction
                </div>
                <p className="text-[13px] text-[#A8B0BE] leading-[1.55]">
                  Measured on Python 3.13 / Windows 11 using <code className="font-code text-[#EEF0F5]">scratch/benchmark_apex_evals.py</code> and <code className="font-code text-[#EEF0F5]">python -m pytest tests/</code>.
                </p>
              </div>
              <div className="md:col-span-5">
                <BenchmarkRadar3D selectedPillarIndex={selectedPillar} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
