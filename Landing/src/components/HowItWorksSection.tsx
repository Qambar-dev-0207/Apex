"use client";

import { useEffect, useRef, useState } from "react";
import ApexFace, { ApexFaceExpression } from "./ApexFace";
import { Doodle } from "./DoodleSprite";

interface NotebookPage {
  num: string;
  stage: string;
  title: string;
  text: string;
  annotation: string;
  expression: ApexFaceExpression;
  diagramLabel: string;
  detailLine: string;
}

const PAGES: NotebookPage[] = [
  {
    num: "01",
    stage: "Plan",
    title: "Compile prompt into a dependency task graph",
    text: "The reflex scout handles trivial shell or status lookups locally. Multi-step requests compile into an acyclic graph where every node declares explicit parent dependencies before execution starts.",
    annotation: "explicit deps=[] graph before execution",
    expression: "thinking",
    diagramLabel: "[view] -> [edit] -> [_verify]",
    detailLine: "src/core/reflex.py + src/models/thinking_path.py",
  },
  {
    num: "02",
    stage: "Run",
    title: "Snapshot before first write and dispatch in parallel",
    text: "Independent graph branches execute concurrently through asyncio.TaskGroup while AgentHarness copies every touched file into backups/harness_<ts>/ before mutating a single byte.",
    annotation: "backup saved before write",
    expression: "idle",
    diagramLabel: "SNAP 01 saved -> parallel worker run",
    detailLine: "src/routers/router.py + src/core/harness.py",
  },
  {
    num: "03",
    stage: "Verify",
    title: "Deterministic syntax and test checks block bad done()",
    text: "After file mutations, AgentHarness._verify() runs Python ast.parse(), json.load(), and configured project tests. Completion calls are rejected if verification reports errors.",
    annotation: "deterministic gate — zero LLM guessing",
    expression: "verifying",
    diagramLabel: "ast.parse(calc.py) -> FAIL or PASS",
    detailLine: "src/core/harness.py (_verify gate)",
  },
  {
    num: "04",
    stage: "Restore",
    title: "Rewind to the last clean checkpoint on detected failure",
    text: "When verification rejects a change, harness.rollback() restores tracked files via shutil.copy2() from backups/harness_<ts>/ so the workspace returns cleanly to pre-write state.",
    annotation: "clean undo + retry safe replacement",
    expression: "restored",
    diagramLabel: "shutil.copy2(backup, workspace) -> clean",
    detailLine: "src/core/harness.py (rollback)",
  },
];

export default function HowItWorksSection() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = el.offsetHeight - window.innerHeight;
      if (total <= 0) return;
      const scrolled = Math.min(total, Math.max(0, -rect.top));
      const ratio = scrolled / total;
      const idx = Math.min(PAGES.length - 1, Math.floor(ratio * PAGES.length));
      setActiveIdx(idx);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const active = PAGES[activeIdx];

  return (
    <section
      id="how-it-works"
      className="panel-paper w-full text-[#111111] border-b border-[rgba(17,17,17,0.16)] relative"
      aria-label="How it works"
    >
      <div ref={containerRef} className="lg:min-h-[180vh] relative">
        <div className="lg:sticky lg:top-[72px] studio-container py-14 md:py-20">
          {/* Header Row */}
          <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-8 gap-y-4 mb-10 items-end">
            <div className="col-span-4 md:col-span-5 lg:col-span-6">
              <div className="flex flex-wrap items-center gap-4 mb-2">
                <h2 className="font-display text-[clamp(32px,3.6vw,48px)] text-[#111111]">
                  How it <span className="italic text-[#B91C2E]">works</span>
                </h2>
                <a
                  href="#architecture"
                  className="font-mono-label text-[11px] px-3 py-1 ink-btn inline-flex items-center min-h-[44px]"
                >
                  Skip sequence
                </a>
              </div>
              <p className="font-prose text-[16px] text-[#33373E]">
                Four sequential stages turn into one deterministic execution loop as you scroll or step through.
              </p>
            </div>

            <div
              className="col-span-4 md:col-span-3 lg:col-span-6 flex flex-wrap lg:justify-end gap-2"
              role="tablist"
              aria-label="How it works notebook pages"
            >
              {PAGES.map((p, idx) => {
                const selected = idx === activeIdx;
                return (
                  <button
                    key={p.num}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveIdx(idx)}
                    className={`min-h-[44px] px-3.5 py-1.5 rounded-[6px] border-[1.5px] font-mono-label text-[12px] font-medium cursor-pointer transition-colors ${
                      selected
                        ? "bg-[#111111] text-[#F4F1EA] border-[#111111]"
                        : "bg-[#F4F1EA] text-[#111111] border-[rgba(17,17,17,0.28)] hover:border-[#111111]"
                    }`}
                  >
                    {p.num}. {p.stage}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Page Card + Step Index */}
          <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-8 items-stretch">
            <div className="col-span-4 md:col-span-8 lg:col-span-8 relative">
              <div
                className="hidden sm:block absolute -top-6 right-6 z-20 pointer-events-none"
                aria-hidden="true"
              >
                <ApexFace expression={active.expression} decorative className="w-11 h-11" />
              </div>

              <div className="ink-panel p-6 sm:p-8 h-full flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(17,17,17,0.18)] pb-3 mb-5">
                    <span className="font-mono-label text-[11.5px] font-semibold uppercase text-[#B91C2E]">
                      Stage {active.num} · {active.stage}
                    </span>
                    <span className="font-terminal text-[12px] text-[#525760]">
                      {active.detailLine}
                    </span>
                  </div>

                  <h3 className="font-display text-[clamp(24px,2.5vw,32px)] text-[#111111] mb-4">
                    {active.title}
                  </h3>

                  <p className="font-prose text-[16.5px] text-[#33373E] mb-6">
                    {active.text}
                  </p>
                </div>

                <div className="panel-ink ink-slab p-4 flex flex-wrap items-center justify-between gap-3">
                  <code className="font-terminal text-[13px] text-[#F4F1EA]">
                    {active.diagramLabel}
                  </code>
                  <div className="flex items-center gap-2">
                    <Doodle id="doodle-arrow-straight" className="w-6 h-4 text-[#F4F1EA] -scale-x-100" />
                    <span className="font-note text-[19px] text-[#F4F1EA]">
                      {active.annotation}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-span-4 md:col-span-8 lg:col-span-4 flex flex-col gap-3">
              {PAGES.map((p, idx) => {
                const isDone = idx <= activeIdx;
                const isCurrent = idx === activeIdx;
                return (
                  <button
                    key={p.num}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`text-left p-4 rounded-[6px] border min-h-[44px] transition-colors cursor-pointer ${
                      isCurrent
                        ? "bg-[#111111] text-[#F4F1EA] border-[#111111] shadow-[3px_3px_0_#B91C2E]"
                        : isDone
                        ? "bg-[#F4F1EA] text-[#111111] border-[#111111]"
                        : "bg-[#F4F1EA] text-[#525760] border-dashed border-[#7B8089]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-label text-[12px] font-medium">
                        {p.num}. {p.stage}
                      </span>
                      <span className="font-mono-label text-[10.5px] uppercase">
                        {isCurrent ? "Active" : isDone ? "Committed" : "Planned"}
                      </span>
                    </div>
                  </button>
                );
              })}

              <div className="hidden lg:flex items-center gap-2 pt-2">
                <Doodle id="doodle-arrow-loop" className="w-9 h-6 text-[#B91C2E]" />
                <span className="font-note text-[20px] text-[#B91C2E]">
                  scroll or select stage
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
