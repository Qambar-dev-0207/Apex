"use client";

import { useState, useEffect } from "react";
import { Check, Copy, Pause, Play, RotateCcw, StepForward } from "lucide-react";
import PixelMascot, { PixelMascotState } from "./PixelMascot";

interface TranscriptBeat {
  id: string;
  label: string;
  stateBadge: string;
  mascotState: PixelMascotState;
  command: string;
  lines: { tone: "neutral" | "pass" | "fail" | "checkpoint"; text: string }[];
  activeNodeIndex: number;
}

const TRANSCRIPT_BEATS: TranscriptBeat[] = [
  {
    id: "intent",
    label: "1. Intent",
    stateBadge: "Inspecting",
    mascotState: "analyzing",
    command: "goal: coerce inputs in calc.py add(a, b) and pass syntax verification",
    lines: [
      { tone: "neutral", text: "AgentHarness(project_root=workspace) initialized" },
      { tone: "neutral", text: "snapshot_dir = backups/harness_1797072175" },
    ],
    activeNodeIndex: 0,
  },
  {
    id: "plan",
    label: "2. Plan graph",
    stateBadge: "Planned",
    mascotState: "analyzing",
    command: "dispatch -> view(calc.py) -> edit(calc.py) -> _verify() -> done()",
    lines: [
      { tone: "neutral", text: "[1] view(calc.py)                deps=[]" },
      { tone: "neutral", text: "[2] edit(calc.py)                deps=[1]" },
      { tone: "neutral", text: "[3] _verify()                    deps=[2]" },
      { tone: "neutral", text: "[4] done()                       deps=[3]" },
    ],
    activeNodeIndex: 0,
  },
  {
    id: "execute",
    label: "3. Execute",
    stateBadge: "Editing",
    mascotState: "coding",
    command: "h._dispatch('edit', {'path': 'calc.py', 'old_string': 'return a + b', 'new_string': 'return a +'})",
    lines: [
      { tone: "neutral", text: "VIEW:     1\tdef add(a: int, b: int) -> int:\n          2\t    return a + b" },
      { tone: "checkpoint", text: "SNAPSHOT: backed up calc.py to backups/harness_1797072175/calc.py" },
      { tone: "neutral", text: "BAD_EDIT: {'success': True, 'output': 'edited calc.py (1 replacement(s))'}" },
    ],
    activeNodeIndex: 1,
  },
  {
    id: "fail",
    label: "4. Verify failure",
    stateBadge: "Check failed",
    mascotState: "determined",
    command: "await h._verify()",
    lines: [
      { tone: "fail", text: "VERIFY_FAIL: {'ran': True, 'success': False, 'type': 'syntax'," },
      { tone: "fail", text: "  'errors': ['SyntaxError in calc.py (line 2): invalid syntax']}" },
      { tone: "fail", text: "DONE_GATE: done() rejected while _last_verify_failed == True" },
    ],
    activeNodeIndex: 2,
  },
  {
    id: "rollback",
    label: "5. Rollback",
    stateBadge: "Restored",
    mascotState: "determined",
    command: "h.rollback()",
    lines: [
      { tone: "checkpoint", text: "ROLLBACK: {'success': True, 'output': 'restored 1 files from backups\\\\harness_1797072175'}" },
      { tone: "neutral", text: "calc.py restored to pre-write contents: return a + b" },
    ],
    activeNodeIndex: 3,
  },
  {
    id: "replan",
    label: "6. Replan",
    stateBadge: "Retrying",
    mascotState: "coding",
    command: "h._dispatch('edit', {'path': 'calc.py', 'old_string': 'return a + b', 'new_string': 'return int(a) + int(b)'})",
    lines: [
      { tone: "neutral", text: "GOOD_EDIT: {'success': True, 'output': 'edited calc.py (1 replacement(s))'}" },
    ],
    activeNodeIndex: 4,
  },
  {
    id: "pass",
    label: "7. Pass",
    stateBadge: "Verified",
    mascotState: "proud",
    command: "await h._verify()",
    lines: [
      { tone: "pass", text: "VERIFY_PASS: {'ran': True, 'success': True," },
      { tone: "pass", text: "  'output': 'All syntax checks passed (no project test command configured).', 'errors': []}" },
    ],
    activeNodeIndex: 5,
  },
];

const GRAPH_NODES = [
  { id: "view", label: "1. View", sub: "calc.py" },
  { id: "edit1", label: "2. Edit #1", sub: "return a +" },
  { id: "verify1", label: "3. Verify", sub: "Failed: syntax error", failed: true },
  { id: "rollback", label: "4. Rollback", sub: "backups/harness_*", checkpoint: true },
  { id: "edit2", label: "5. Edit #2", sub: "int(a) + int(b)" },
  { id: "verify2", label: "6. Verified", sub: "Syntax OK", passed: true },
];

export default function WatchTaskSection() {
  const [beatIdx, setBeatIdx] = useState(3);
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setBeatIdx((prev) => {
        if (prev >= TRANSCRIPT_BEATS.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 2000);
    return () => clearInterval(timer);
  }, [playing]);

  const current = TRANSCRIPT_BEATS[beatIdx];
  const fullTranscript = TRANSCRIPT_BEATS.map(
    (b) => `[${b.label}] $ ${b.command}\n${b.lines.map((l) => `  ${l.text}`).join("\n")}`
  ).join("\n\n");

  const handleCopyTranscript = async () => {
    try {
      await navigator.clipboard.writeText(fullTranscript);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      id="watch-task"
      className="panel-paper w-full text-[#111111] border-b border-[rgba(17,17,17,0.16)]"
      aria-label="Watch a task run"
    >
      <div className="studio-container py-16 md:py-24">
        <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-8 gap-y-10">
          {/* Cols 1-4: Sticky Editorial Intro (no awkward box clutter) */}
          <div className="col-span-4 md:col-span-8 lg:col-span-4 lg:sticky lg:top-24 self-start">
            <div className="w-12 h-[2px] bg-[#111111] mb-4" aria-hidden="true" />
            <h2 className="font-display text-[clamp(32px,3.6vw,48px)] text-[#111111] mb-4">
              Watch a <span className="italic text-[#B91C2E]">task</span> run
            </h2>
            <p className="font-prose text-[16.5px] text-[#111111] mb-4">
              This transcript was captured directly from APEX’s AgentHarness and deterministic AST verifier running locally in Python.
            </p>
            <p className="font-prose text-[15.5px] text-[#33373E]">
              When an edit introduces a syntax error, verification blocks completion, restores the pre-write backup, and verifies a corrected replacement.
            </p>
          </div>

          {/* Cols 5-12: Architectural Ink Terminal Specimen + Clean Execution Graph */}
          <div className="col-span-4 md:col-span-8 lg:col-span-8 space-y-6">
            <div className="panel-ink ink-slab shadow-[4px_4px_0_#33373E] overflow-hidden">
              {/* Terminal Title Bar */}
              <div className="px-4 py-3 border-b border-[rgba(244,241,234,0.18)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-0.5 border border-[rgba(244,241,234,0.3)] rounded-[4px] bg-[#111111]">
                    <PixelMascot state={current.mascotState} scale={2} />
                  </div>
                  <div>
                    <div className="font-mono-label text-[12px] font-medium text-[#F4F1EA]">
                      Captured AgentHarness transcript
                    </div>
                    <div className="font-terminal text-[12px] text-[#D2D6DC]">
                      src/core/harness.py — {current.label}
                    </div>
                  </div>
                </div>

                <span
                  className={`font-mono-label text-[11px] font-semibold px-2.5 py-1 rounded-[4px] border ${
                    current.id === "fail" || current.id === "rollback"
                      ? "bg-[#F4F1EA] text-[#B91C2E] border-[#B91C2E]"
                      : current.id === "pass"
                      ? "bg-[#F4F1EA] text-[#111111] border-[#F4F1EA]"
                      : "bg-[#111111] text-[#F4F1EA] border-[rgba(244,241,234,0.3)]"
                  }`}
                >
                  {current.stateBadge}
                </span>
              </div>

              {/* Beat Controls */}
              <div className="px-4 py-2.5 border-b border-[rgba(244,241,234,0.14)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                      if (reduced) {
                        setPlaying(false);
                        setBeatIdx((prev) => (prev + 1) % TRANSCRIPT_BEATS.length);
                        return;
                      }
                      setPlaying(!playing);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[6px] border border-[rgba(244,241,234,0.3)] text-[#F4F1EA] hover:bg-[#F4F1EA] hover:text-[#111111] font-mono-label text-[12px] cursor-pointer transition-colors"
                  >
                    {playing ? (
                      <>
                        <Pause size={13} strokeWidth={2} aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play size={13} strokeWidth={2} aria-hidden="true" />
                        <span>Play</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setBeatIdx((prev) => (prev + 1) % TRANSCRIPT_BEATS.length);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[6px] border border-[rgba(244,241,234,0.3)] text-[#F4F1EA] hover:bg-[#F4F1EA] hover:text-[#111111] font-mono-label text-[12px] cursor-pointer transition-colors"
                  >
                    <StepForward size={13} strokeWidth={2} aria-hidden="true" />
                    <span>Step</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setBeatIdx(0);
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[6px] border border-[rgba(244,241,234,0.3)] text-[#F4F1EA] hover:bg-[#F4F1EA] hover:text-[#111111] font-mono-label text-[12px] cursor-pointer transition-colors"
                  >
                    <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
                    <span>Restart</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleCopyTranscript}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[6px] border border-[rgba(244,241,234,0.3)] text-[#F4F1EA] hover:bg-[#F4F1EA] hover:text-[#111111] font-mono-label text-[12px] cursor-pointer transition-colors"
                >
                  {copied ? (
                    <>
                      <Check size={13} strokeWidth={2} aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} strokeWidth={2} aria-hidden="true" />
                      <span>Copy transcript</span>
                    </>
                  )}
                </button>
              </div>

              {/* Clean Segmented Beat Tabs */}
              <div
                className="px-4 py-1.5 border-b border-[rgba(244,241,234,0.14)] flex flex-wrap gap-1"
                role="tablist"
                aria-label="Transcript beats"
              >
                {TRANSCRIPT_BEATS.map((beat, idx) => {
                  const selected = idx === beatIdx;
                  return (
                    <button
                      key={beat.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => {
                        setPlaying(false);
                        setBeatIdx(idx);
                      }}
                      className={`min-h-[44px] px-3 rounded-[4px] font-mono-label text-[11.5px] cursor-pointer transition-colors ${
                        selected
                          ? "bg-[#F4F1EA] text-[#111111] font-semibold"
                          : "text-[#D2D6DC] hover:text-[#F4F1EA]"
                      }`}
                    >
                      {beat.label}
                    </button>
                  );
                })}
              </div>

              {/* Selectable Transcript Log (aria-live="off") */}
              <div
                className="p-5 font-terminal text-[13px] leading-[1.65] space-y-4 select-text overflow-x-auto bg-[#111111]"
                aria-live="off"
                tabIndex={0}
                role="region"
                aria-label="Captured terminal transcript"
              >
                <div className="text-[#F4F1EA] pb-3 border-b border-[rgba(244,241,234,0.16)]">
                  $ {current.command}
                </div>
                <div className="space-y-2">
                  {current.lines.map((line, i) => (
                    <pre
                      key={i}
                      className={`whitespace-pre-wrap break-words ${
                        line.tone === "fail"
                          ? "bg-[#F4F1EA] text-[#B91C2E] px-2.5 py-1 border-l-4 border-[#B91C2E] font-medium"
                          : line.tone === "checkpoint"
                          ? "bg-[#F4F1EA] text-[#111111] px-2.5 py-1 border-l-4 border-[#B91C2E] font-medium"
                          : line.tone === "pass"
                          ? "bg-[#F4F1EA] text-[#111111] px-2.5 py-1 border-l-4 border-[#111111] font-medium"
                          : "text-[#F4F1EA]"
                      }`}
                    >
                      {line.text}
                    </pre>
                  ))}
                </div>
              </div>
            </div>

            {/* Clean Architectural SVG Task Graph Panel */}
            <div className="ink-panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h3 className="font-mono-label font-semibold text-[12.5px] uppercase text-[#111111]">
                  Execution graph from this run
                </h3>
                <span className="font-note text-[19px] text-[#B91C2E]">
                  failed node loops back to snapshot
                </span>
              </div>

              <div
                className="overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label="Execution graph from this run"
              >
                <svg
                  viewBox="0 0 840 160"
                  className="w-full min-w-[680px] h-auto block"
                  role="img"
                  aria-label="Task graph showing view, edit 1, failed verify syntax error, rollback, edit 2, and verified pass"
                >
                  <path
                    d="M 70 82 L 770 82"
                    fill="none"
                    stroke="#7B8089"
                    strokeWidth="2"
                    strokeDasharray="6 4"
                  />
                  <path
                    d="M 350 56 C 348 20, 72 22, 70 56"
                    fill="none"
                    stroke="#B91C2E"
                    strokeWidth="2.5"
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                  />
                  <polygon points="70,56 64,45 76,45" fill="#B91C2E" />
                  <text
                    x="210"
                    y="16"
                    textAnchor="middle"
                    fill="#B91C2E"
                    fontSize="13.5"
                    fontFamily="var(--font-note), cursive"
                  >
                    Rollback arc to pre-write snapshot
                  </text>

                  {GRAPH_NODES.map((node, idx) => {
                    const cx = 70 + idx * 140;
                    const isActive = idx === current.activeNodeIndex;
                    const fill = isActive ? "#111111" : "#F4F1EA";
                    const textFill = isActive ? "#F4F1EA" : "#111111";
                    const stroke = node.failed ? "#B91C2E" : "#111111";

                    return (
                      <g key={node.id}>
                        <rect
                          x={cx - 58}
                          y="56"
                          width="116"
                          height="52"
                          rx="6"
                          fill={fill}
                          stroke={stroke}
                          strokeWidth={isActive || node.failed ? "2.25" : "1.5"}
                          strokeDasharray={node.failed ? "5 3" : undefined}
                        />
                        <text
                          x={cx}
                          y="78"
                          textAnchor="middle"
                          fill={textFill}
                          fontSize="11.5"
                          fontWeight="500"
                          fontFamily="var(--font-mono), monospace"
                        >
                          {node.label}
                        </text>
                        <text
                          x={cx}
                          y="95"
                          textAnchor="middle"
                          fill={isActive ? "#D2D6DC" : node.failed ? "#B91C2E" : "#525760"}
                          fontSize="10"
                          fontFamily="var(--font-body), sans-serif"
                        >
                          {node.sub}
                        </text>
                        {node.failed && (
                          <text
                            x={cx}
                            y="132"
                            textAnchor="middle"
                            fill="#B91C2E"
                            fontSize="11"
                            fontWeight="600"
                            fontFamily="var(--font-mono), monospace"
                          >
                            FAILED: SYNTAX ERROR
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* Accessible Static Transcript */}
            <details className="border-t border-[rgba(17,17,17,0.18)] pt-2">
              <summary className="cursor-pointer font-ui font-medium text-[14px] text-[#111111] hover:text-[#B91C2E] min-h-[44px] flex items-center">
                Read full static transcript
              </summary>
              <pre className="mt-2 font-terminal text-[12px] leading-[1.6] text-[#111111] whitespace-pre-wrap break-words bg-[#EAE5DA] p-4 rounded-[6px] border border-[rgba(17,17,17,0.2)]">
                {fullTranscript}
              </pre>
            </details>
          </div>
        </div>
      </div>
    </section>
  );
}
