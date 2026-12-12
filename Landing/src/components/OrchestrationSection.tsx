"use client";

import { useState } from "react";
import { Compass, Cpu, GitBranch, Play, ShieldCheck } from "lucide-react";

interface PipelineStage {
  num: string;
  id: string;
  title: string;
  shortDesc: string;
  module: string;
  detail: string;
  traceSnippet: string;
  icon: typeof Compass;
}

const STAGES: PipelineStage[] = [
  {
    num: "01",
    id: "intent",
    title: "Intent",
    shortDesc: "Filter trivial commands locally; classify complex goals",
    module: "src/core/reflex.py",
    detail:
      "Reflex checks greetings, !shell passthroughs, /slash commands, and regex tool patterns locally before touching an LLM. Non-trivial prompts fire a parallel PrefetchBundle.",
    traceSnippet: `reflex.evaluate("git status")
-> matched=True (regex_auto_tool)
-> needs_llm=False · dispatched directly in < 10 µs`,
    icon: Compass,
  },
  {
    num: "02",
    id: "plan",
    title: "Plan",
    shortDesc: "Compile goal into a dependency-ordered Task DAG",
    module: "src/models/thinking_path.py",
    detail:
      "ThinkingPath generates a structured ExecutionPlan with explicit step IDs and dependencies, then coerces and validates acyclic order (dep < step.id) before execution.",
    traceSnippet: `ExecutionPlan(steps=[
  TaskStep(id=1, tool="code_compass", deps=[]),
  TaskStep(id=2, tool="filesystem",   deps=[1]),
  TaskStep(id=3, tool="shell",        deps=[2]),
])`,
    icon: GitBranch,
  },
  {
    num: "03",
    id: "delegate",
    title: "Delegate",
    shortDesc: "Route each step to the matching model or local Ollama",
    module: "src/routers/router.py",
    detail:
      "SmartRouter assigns fast turns to Groq (llama-3.1-8b), coding loops to MiMo v2.5-pro, planning to Gemini 3.8 Flash, or routes everything locally when APEX_SOVEREIGN=1.",
    traceSnippet: `SmartRouter.select(task_type="code_edit")
-> cloud_hybrid: mimo-v2.5-pro (fallback: groq/llama-3.1-8b)
-> sovereign_1:  ollama/qwen2.5-coder:latest`,
    icon: Cpu,
  },
  {
    num: "04",
    id: "execute",
    title: "Execute",
    shortDesc: "Run independent DAG branches via asyncio.TaskGroup",
    module: "src/core/executor.py",
    detail:
      "ParallelExecutor dispatches independent DAG nodes concurrently while AgentHarness snapshots any modified file into backups/harness_<ts>/ prior to the first write.",
    traceSnippet: `ParallelExecutor.run(plan)
-> batch_1: [step_1, step_2] running via TaskGroup
-> snapshot: backups/harness_1735/src/router.py saved`,
    icon: Play,
  },
  {
    num: "05",
    id: "verify",
    title: "Verify",
    shortDesc: "Check assertions and roll back local files on error",
    module: "src/core/harness.py",
    detail:
      "Deterministic guards verify multi_edit chunk matching, subprocess exit codes, and blocked path invariants. Failures invoke harness.rollback() to restore pre-write files.",
    traceSnippet: `verify(exit_code=1) -> failure detected
-> harness.rollback() restored 2 files (sha256 verified)
-> assembler surfaced diff & failure trace`,
    icon: ShieldCheck,
  },
];

export default function OrchestrationSection() {
  const [activeStage, setActiveStage] = useState(0);
  const current = STAGES[activeStage];

  return (
    <section
      id="orchestration"
      className="w-full bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
      aria-label="Orchestration Pipeline"
    >
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)]">
        {/* Header */}
        <div className="p-6 sm:p-8 lg:p-10 border-b border-[rgba(238,240,245,0.09)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-[660px]">
            <div className="font-code text-[12px] text-[#848D9C] mb-2">
              <span className="text-[#FF5A26]">04</span> · Orchestration pipeline
            </div>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#EEF0F5] tracking-[-0.02em]">
              From prompt to dependency-ordered execution
            </h2>
          </div>
          <p className="text-[14px] text-[#A8B0BE] max-w-[440px]">
            Five deterministic dispatch stages connect pre-LLM filtering, DAG planning, model routing, and rollback verification.
          </p>
        </div>

        {/* 5-Column Interactive Pipeline Grid */}
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 border-b border-[rgba(238,240,245,0.09)] divide-y sm:divide-y-0 sm:divide-x divide-[rgba(238,240,245,0.09)]"
          role="tablist"
          aria-label="Orchestration pipeline stages"
        >
          {STAGES.map((stage, idx) => {
            const Icon = stage.icon;
            const isSelected = activeStage === idx;
            return (
              <button
                key={stage.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveStage(idx)}
                className={`p-5 sm:p-6 text-left transition-colors duration-150 cursor-pointer flex flex-col justify-between gap-4 ${
                  isSelected
                    ? "bg-[#171A20]"
                    : "bg-[#0A0B0D] hover:bg-[#101216]"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`font-code text-[12px] ${
                      isSelected ? "text-[#FF5A26]" : "text-[#848D9C]"
                    }`}
                  >
                    {stage.num}
                  </span>
                  <Icon
                    size={16}
                    strokeWidth={1.5}
                    className={isSelected ? "text-[#EEF0F5]" : "text-[#848D9C]"}
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <div className="text-[16px] font-medium text-[#EEF0F5] mb-1">{stage.title}</div>
                  <p className="text-[13px] text-[#A8B0BE] leading-[1.5]">{stage.shortDesc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Stage Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 bg-[#101216]">
          <div className="lg:col-span-6 p-6 sm:p-8 lg:border-r border-b lg:border-b-0 border-[rgba(238,240,245,0.09)] flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 font-code text-[12px] text-[#848D9C] mb-2">
                <span className="text-[#FF5A26]">Stage {current.num}</span>
                <span>·</span>
                <span>{current.module}</span>
              </div>
              <h3 className="text-[20px] font-medium text-[#EEF0F5] mb-2">{current.title}</h3>
              <p className="text-[14px] text-[#A8B0BE] leading-[1.6]">{current.detail}</p>
            </div>
          </div>

          <div className="lg:col-span-6 p-6 sm:p-8 bg-[#0D0F12]">
            <div className="font-code text-[12px] text-[#848D9C] mb-2">Execution trace</div>
            <pre className="font-code text-[13px] text-[#EEF0F5] leading-[1.6] bg-[#0A0B0D] border border-[rgba(238,240,245,0.09)] rounded-lg p-4 overflow-x-auto">
              <code>{current.traceSnippet}</code>
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
}
