"use client";

import { useState, useEffect } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Play,
  RotateCcw,
  Terminal,
} from "lucide-react";
import { MOTION_EASE } from "../lib/motion";

interface ReplayStep {
  id: string;
  num: string;
  label: string;
  status: "ready" | "plan" | "error" | "restored";
  command: string;
  lines: { kind: "muted" | "ok" | "accent" | "err" | "code"; text: string }[];
  footerNote: string;
}

const REPLAY_STEPS: ReplayStep[] = [
  {
    id: "intent",
    num: "01",
    label: "Intent & AST",
    status: "ready",
    command: '> refactor token validator in src/auth/jwt.py and run pytest',
    lines: [
      { kind: "muted", text: "APEX · workspace=AuditProj · mode=hybrid (APEX_SOVEREIGN=0)" },
      { kind: "ok", text: "✓ CodeCompass indexed 119 files (AST signatures · 668 ms)" },
      { kind: "ok", text: "✓ Reflex Scout matched multi-file edit -> AgentHarness" },
      { kind: "code", text: "snapshot pre-write: src/auth/jwt.py -> backups/harness_1735/jwt.py" },
      { kind: "muted", text: "sha256 before: 8f3c1e4a9b02...d71a" },
    ],
    footerNote: "Pre-write file snapshot captured before any mutation",
  },
  {
    id: "dag",
    num: "02",
    label: "Task DAG",
    status: "plan",
    command: "ExecutionPlan // 4 steps (acyclic dep < step.id validated)",
    lines: [
      { kind: "code", text: "[1] code_compass.query('verify_jwt')        deps=[]" },
      { kind: "code", text: "[2] harness.multi_edit('src/auth/jwt.py')   deps=[1]" },
      { kind: "code", text: "[3] shell.execute('pytest tests/test_auth.py') deps=[2]" },
      { kind: "code", text: "[4] harness.rollback() on non-zero exit     deps=[3]" },
      { kind: "ok", text: "✓ Socratic critique gate: 0 blocked paths (.env, .git/ protected)" },
    ],
    footerNote: "DAG planner orders dependencies; harness guards protected paths",
  },
  {
    id: "failure",
    num: "03",
    label: "Edit failure",
    status: "error",
    command: "harness._dispatch('multi_edit', 'src/auth/jwt.py')",
    lines: [
      { kind: "code", text: "chunk 1/2 staged: update decode_claims(leeway=30)" },
      { kind: "err", text: "✗ chunk 2/2 failed: old_string not found in src/auth/jwt.py" },
      { kind: "err", text: "✗ aborting batch: partial file mutation rejected" },
      { kind: "muted", text: "triggering automated harness.rollback() from backups/harness_1735/" },
    ],
    footerNote: "Atomic multi_edit validates all chunks and triggers rollback on error",
  },
  {
    id: "rollback",
    num: "04",
    label: "SHA-256 Rollback",
    status: "restored",
    command: "harness.rollback() // restore verified",
    lines: [
      { kind: "ok", text: "✓ Restored src/auth/jwt.py from backups/harness_1735/jwt.py" },
      { kind: "ok", text: "✓ sha256 after: 8f3c1e4a9b02...d71a (bit-for-bit match)" },
      { kind: "accent", text: "→ Re-queued step [2] with refreshed file lines via view()" },
      { kind: "muted", text: "Note: rollback covers local files; external API/shell calls are out of scope" },
    ],
    footerNote: "Workspace left clean with exact SHA-256 parity",
  },
];

const QUICKSTART_CMD =
  "git clone https://github.com/Qambar-dev-0207/Apex.git && cd Apex && pip install -r requirements.txt && python main.py --tui";

export default function HeroSection() {
  const [activeStep, setActiveStep] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    if (!isAutoPlaying || shouldReduceMotion) return;
    const timer = setInterval(() => {
      setActiveStep((prev) => {
        if (prev >= REPLAY_STEPS.length - 1) {
          setIsAutoPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 2400);
    return () => clearInterval(timer);
  }, [isAutoPlaying, shouldReduceMotion]);

  const handleReplay = () => {
    setActiveStep(0);
    if (!shouldReduceMotion) {
      setIsAutoPlaying(true);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(QUICKSTART_CMD);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const step = REPLAY_STEPS[activeStep];

  return (
    <section
      id="hero"
      className="w-full bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
      aria-label="APEX Agent Framework Overview"
    >
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)]">
        {/* Main 12-Column Split Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column: Clear Positioning, Actions & Install Block */}
          <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-8 lg:border-r border-b lg:border-b-0 border-[rgba(238,240,245,0.09)]">
            <div>
              {/* Coordinate Eyebrow */}
              <div className="flex items-center gap-2 text-[12px] font-code text-[#848D9C] mb-6">
                <span className="text-[#FF5A26]">01</span>
                <span>·</span>
                <span>Local-first Python agent framework</span>
              </div>

              {/* Headline */}
              <motion.h1
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: MOTION_EASE.enter }}
                className="text-3xl sm:text-4xl lg:text-[44px] font-medium text-[#EEF0F5] leading-[1.08] tracking-[-0.025em] mb-4"
              >
                A local-first agent framework that rolls back its own mistakes
              </motion.h1>

              {/* Subhead */}
              <p className="text-[15px] text-[#A8B0BE] leading-[1.6] max-w-[48ch] mb-6">
                APEX decomposes engineering goals into dependency-ordered Task DAGs, runs file edits inside guarded sandboxes, and restores pre-write SHA-256 snapshots when verification fails.
              </p>

              {/* Two Actions Only (Unslop Rule) */}
              <div className="flex flex-wrap items-center gap-3 mb-6">
                <a
                  href="#quickstart"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById("quickstart")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-[#EEF0F5] hover:bg-white text-[#0A0B0D] text-[14px] font-medium transition-colors duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]"
                >
                  <span>Run locally</span>
                  <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
                </a>

                <a
                  href="https://github.com/Qambar-dev-0207/Apex"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-[#171A20] hover:bg-[#1E222A] border border-[rgba(238,240,245,0.14)] text-[#EEF0F5] text-[14px] font-medium transition-colors duration-150"
                >
                  <span>View source</span>
                  <ArrowUpRight size={16} strokeWidth={1.5} className="text-[#848D9C]" aria-hidden="true" />
                </a>
              </div>

              {/* Copyable Quickstart Command */}
              <div className="rounded-lg bg-[#101216] border border-[rgba(238,240,245,0.1)] p-3">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="font-code text-[12px] text-[#848D9C] flex items-center gap-1.5">
                    <Terminal size={14} strokeWidth={1.5} aria-hidden="true" />
                    <span>Quickstart</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-[12px] font-code text-[#A8B0BE] hover:text-[#EEF0F5] hover:bg-[#171A20] transition-colors duration-150 cursor-pointer"
                    aria-label="Copy install command"
                  >
                    {copied ? (
                      <>
                        <Check size={13} strokeWidth={1.5} className="text-[#4CC38A]" aria-hidden="true" />
                        <span className="text-[#4CC38A]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy size={13} strokeWidth={1.5} aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="font-code text-[12px] text-[#EEF0F5] leading-[1.6] whitespace-pre-wrap break-words py-1">
                  <code>
                    $ git clone https://github.com/Qambar-dev-0207/Apex.git{"\n"}
                    $ cd Apex &amp;&amp; pip install -r requirements.txt &amp;&amp; python main.py --tui
                  </code>
                </pre>
              </div>
            </div>

            {/* Grounded Factual Metadata Sub-Grid */}
            <div className="grid grid-cols-3 border border-[rgba(238,240,245,0.09)] rounded-lg bg-[#101216] divide-x divide-[rgba(238,240,245,0.09)]">
              <div className="p-3">
                <div className="font-code text-[14px] font-medium text-[#EEF0F5]">Python 3.10+</div>
                <div className="text-[12px] text-[#848D9C] mt-0.5">Host runtime</div>
              </div>
              <div className="p-3">
                <div className="font-code text-[14px] font-medium text-[#EEF0F5]">470 / 473</div>
                <div className="text-[12px] text-[#848D9C] mt-0.5">Pytest suite</div>
              </div>
              <div className="p-3">
                <div className="font-code text-[14px] font-medium text-[#EEF0F5]">22 + 35</div>
                <div className="text-[12px] text-[#848D9C] mt-0.5">DAG &amp; harness tools</div>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Real Product Terminal & Rollback Demo */}
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 bg-[#0D0F12] flex flex-col justify-between gap-5">
            {/* Terminal Window Header + Step Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[14px] font-medium text-[#EEF0F5]">
                  Armory CLI &amp; AgentHarness trace
                </div>
                <div className="text-[12px] text-[#848D9C]">
                  Interactive workflow: intent, Task DAG, failed edit, and SHA-256 rollback
                </div>
              </div>

              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#171A20] hover:bg-[#1E222A] border border-[rgba(238,240,245,0.12)] text-[12px] font-code text-[#EEF0F5] transition-colors duration-150 cursor-pointer"
              >
                {isAutoPlaying ? (
                  <>
                    <RotateCcw size={13} strokeWidth={1.5} className="text-[#FF5A26]" aria-hidden="true" />
                    <span>Restart</span>
                  </>
                ) : (
                  <>
                    <Play size={13} strokeWidth={1.5} className="text-[#FF5A26]" aria-hidden="true" />
                    <span>Play trace</span>
                  </>
                )}
              </button>
            </div>

            {/* 4 Step Tabs */}
            <div
              className="grid grid-cols-2 sm:grid-cols-4 border border-[rgba(238,240,245,0.09)] rounded-lg overflow-hidden bg-[#101216] divide-y sm:divide-y-0 sm:divide-x divide-[rgba(238,240,245,0.09)]"
              role="tablist"
              aria-label="Workflow replay steps"
            >
              {REPLAY_STEPS.map((item, idx) => {
                const isSelected = activeStep === idx;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setIsAutoPlaying(false);
                      setActiveStep(idx);
                    }}
                    className={`px-3 py-2.5 text-left transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? "bg-[#171A20] text-[#EEF0F5]"
                        : "bg-[#101216] text-[#848D9C] hover:text-[#A8B0BE] hover:bg-[#14171C]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-code text-[12px] ${isSelected ? "text-[#FF5A26]" : "text-[#848D9C]"}`}>
                        {item.num}
                      </span>
                      {item.status === "error" && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F06469]" aria-hidden="true" />
                      )}
                      {item.status === "restored" && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#4CC38A]" aria-hidden="true" />
                      )}
                    </div>
                    <div className="text-[13px] font-medium mt-0.5 truncate">{item.label}</div>
                  </button>
                );
              })}
            </div>

            {/* Terminal Screen Body */}
            <div className="rounded-xl bg-[#0A0B0D] border border-[rgba(238,240,245,0.12)] overflow-hidden flex-1 flex flex-col justify-between min-h-[296px]">
              {/* Top Window Bar */}
              <div className="px-4 py-2.5 bg-[#101216] border-b border-[rgba(238,240,245,0.09)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="w-2.5 h-2.5 rounded-full bg-[rgba(238,240,245,0.14)]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[rgba(238,240,245,0.14)]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[rgba(238,240,245,0.14)]" />
                </div>
                <span className="font-code text-[12px] text-[#848D9C] truncate">
                  python main.py --tui · AuditProj
                </span>
                <span
                  className={`font-code text-[12px] px-2 py-0.5 rounded ${
                    step.status === "error"
                      ? "bg-[#F06469]/15 text-[#F06469]"
                      : step.status === "restored"
                      ? "bg-[#4CC38A]/15 text-[#4CC38A]"
                      : "bg-[#171A20] text-[#A8B0BE]"
                  }`}
                >
                  {step.status === "error"
                    ? "Mutation aborted"
                    : step.status === "restored"
                    ? "Snapshot verified"
                    : step.status === "plan"
                    ? "DAG compiled"
                    : "Session ready"}
                </span>
              </div>

              {/* Console Output */}
              <div className="p-4 sm:p-5 font-code text-[13px] leading-[1.65] space-y-2 overflow-x-auto">
                <div className="text-[#EEF0F5] pb-2 border-b border-[rgba(238,240,245,0.07)]">
                  {step.command}
                </div>
                <div className="space-y-1.5 pt-1">
                  {step.lines.map((line, i) => (
                    <div
                      key={i}
                      className={
                        line.kind === "ok"
                          ? "text-[#4CC38A]"
                          : line.kind === "err"
                          ? "text-[#F06469]"
                          : line.kind === "accent"
                          ? "text-[#FF6E40]"
                          : line.kind === "code"
                          ? "text-[#EEF0F5]"
                          : "text-[#848D9C]"
                      }
                    >
                      {line.text}
                    </div>
                  ))}
                </div>
              </div>

              {/* Terminal Status Bar (mirrors real Screenshot 2026-05-15 173522.png footer) */}
              <div className="px-4 py-2.5 bg-[#101216] border-t border-[rgba(238,240,245,0.09)] flex flex-wrap items-center justify-between gap-2 font-code text-[12px] text-[#848D9C]">
                <span className="text-[#A8B0BE]">{step.footerNote}</span>
                <span>backups/harness_1735/</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Architectural Sub-Navigation Strip (4 Equal Grid Cells) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-[rgba(238,240,245,0.09)] divide-y sm:divide-y-0 sm:divide-x divide-[rgba(238,240,245,0.09)] bg-[#0A0B0D]">
          {[
            {
              id: "orchestration",
              title: "Task DAG orchestration",
              desc: "Intent to dependency-sorted parallel steps",
            },
            {
              id: "models",
              title: "Hybrid & local routing",
              desc: "Cloud default or offline Ollama via env flag",
            },
            {
              id: "memory",
              title: "Memory & AST index",
              desc: "384-d ChromaDB, JSON state, AST",
            },
            {
              id: "evolution",
              title: "Snapshot rollback",
              desc: "Pre-write backups and verified file restore",
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth" })}
              className="p-4 sm:p-5 text-left hover:bg-[#101216] transition-colors duration-150 cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-[14px] font-medium text-[#EEF0F5] truncate">{item.title}</div>
                <div className="text-[13px] text-[#848D9C] truncate mt-0.5">{item.desc}</div>
              </div>
              <ArrowRight size={15} strokeWidth={1.5} className="text-[#848D9C] shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
