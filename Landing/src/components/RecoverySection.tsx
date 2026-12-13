"use client";

import { useState, useEffect } from "react";
import { RotateCcw } from "lucide-react";
import ApexFace, { ApexFaceExpression } from "./ApexFace";

interface RecoveryTick {
  id: string;
  x: number;
  label: string;
  note: string;
  expression: ApexFaceExpression;
  isFailure?: boolean;
  isCheckpoint?: boolean;
  tree: { path: string; line: string; badge: string; tone: "ink" | "red" | "pencil" }[];
}

const TICKS: RecoveryTick[] = [
  {
    id: "snap",
    x: 70,
    label: "1. Snapshot",
    note: "backups/harness_*/calc.py",
    expression: "idle",
    tree: [
      { path: "src/calc.py", line: "def add(a, b): return a + b", badge: "CLEAN", tone: "ink" },
      { path: "backups/harness_1797072175/calc.py", line: "saved copy before write", badge: "SNAP 01", tone: "ink" },
      { path: ".env", line: "write blocked by sandbox", badge: "LOCKED", tone: "pencil" },
    ],
  },
  {
    id: "edit1",
    x: 210,
    label: "2. Edit #1",
    note: "Writes invalid syntax",
    expression: "thinking",
    tree: [
      { path: "src/calc.py", line: "def add(a, b): return a +", badge: "MODIFIED", tone: "pencil" },
      { path: "backups/harness_1797072175/calc.py", line: "intact baseline copy", badge: "SNAP 01", tone: "ink" },
      { path: ".env", line: "write blocked by sandbox", badge: "LOCKED", tone: "pencil" },
    ],
  },
  {
    id: "verify1",
    x: 350,
    label: "3. Verify",
    note: "SyntaxError (line 2)",
    expression: "failed",
    isFailure: true,
    tree: [
      { path: "src/calc.py", line: "SyntaxError: invalid syntax (line 2)", badge: "VERIFY FAIL", tone: "red" },
      { path: "AgentHarness.done()", line: "rejected (_last_verify_failed=True)", badge: "BLOCKED", tone: "red" },
      { path: "backups/harness_1797072175/calc.py", line: "ready for restore", badge: "SNAP 01", tone: "ink" },
    ],
  },
  {
    id: "rollback",
    x: 490,
    label: "4. Rollback",
    note: "Restores backup copy",
    expression: "restored",
    isCheckpoint: true,
    tree: [
      { path: "src/calc.py", line: "shutil.copy2() -> return a + b", badge: "REVERTED", tone: "red" },
      { path: "backups/harness_1797072175/calc.py", line: "applied checkpoint", badge: "SOURCE", tone: "ink" },
      { path: ".env", line: "untouched", badge: "LOCKED", tone: "pencil" },
    ],
  },
  {
    id: "edit2",
    x: 630,
    label: "5. Edit #2",
    note: "Applies valid fix",
    expression: "verifying",
    tree: [
      { path: "src/calc.py", line: "return int(a) + int(b)", badge: "PATCH #2", tone: "ink" },
      { path: "ast.parse(src/calc.py)", line: "running syntax check...", badge: "PENDING", tone: "pencil" },
      { path: "backups/harness_1797072175/calc.py", line: "backup retained", badge: "SNAP 01", tone: "ink" },
    ],
  },
  {
    id: "verified",
    x: 770,
    label: "6. Verified",
    note: "AST checks pass",
    expression: "restored",
    tree: [
      { path: "src/calc.py", line: "return int(a) + int(b)", badge: "COMMITTED", tone: "ink" },
      { path: "AgentHarness._verify()", line: "success: True, errors: []", badge: "PASS", tone: "ink" },
      { path: "backups/harness_1797072175/calc.py", line: "clean history kept", badge: "SNAP 01", tone: "ink" },
    ],
  },
];

export default function RecoverySection() {
  const [step, setStep] = useState(5);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setStep((prev) => {
        if (prev >= TICKS.length - 1) {
          setRunning(false);
          return prev;
        }
        return prev + 1;
      });
    }, 650);
    return () => clearInterval(timer);
  }, [running]);

  const handleReplay = () => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      setRunning(false);
      setStep(2);
      return;
    }
    setStep(0);
    setRunning(true);
  };

  const active = TICKS[step];

  return (
    <section
      id="recovery"
      className="panel-paper w-full text-[#111111] border-b border-[rgba(17,17,17,0.16)]"
      aria-label="Recovery"
    >
      <div className="studio-container py-16 md:py-24">
        <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-8 gap-y-6 mb-10 items-end">
          <div className="col-span-4 md:col-span-8 lg:col-span-7">
            <div className="w-12 h-[2px] bg-[#111111] mb-4" aria-hidden="true" />
            <h2 className="font-display text-[clamp(32px,3.6vw,48px)] text-[#111111] mb-3">
              Recov<span className="italic text-[#B91C2E]">ery</span>
            </h2>
            <p className="font-prose text-[16.5px] text-[#33373E]">
              Rollback recovers from detected failures only. Before modifying any file, AgentHarness copies the original into <code className="font-terminal font-medium text-[14px] text-[#111111]">backups/harness_&lt;ts&gt;/</code> so you can scrub checkpoints cleanly.
            </p>
          </div>

          <div className="col-span-4 md:col-span-8 lg:col-span-5 flex items-center lg:justify-end">
            <button
              type="button"
              onClick={handleReplay}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 ink-btn-primary font-ui text-[14px] font-medium cursor-pointer"
            >
              <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
              <span>Run a failure</span>
            </button>
          </div>
        </div>

        {/* Interactive Scrubber Timeline (left 7) + Reverting File Tree (right 5) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-12 items-stretch">
          <div className="lg:col-span-7 ink-panel p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-[rgba(17,17,17,0.16)]">
                <div className="flex items-center gap-2.5">
                  <ApexFace expression={active.expression} decorative className="w-8 h-8" />
                  <span className="font-mono-label font-semibold text-[12px] uppercase text-[#111111]">
                    Checkpoint tape
                  </span>
                </div>
                <span className="font-mono-label text-[12px] font-medium text-[#B91C2E]">
                  {active.label} — {active.note}
                </span>
              </div>

              <div
                className="overflow-x-auto"
                tabIndex={0}
                role="region"
                aria-label="Checkpoint ledger diagram"
              >
                <svg
                  viewBox="0 0 840 164"
                  className="w-full min-w-[600px] h-auto block"
                  role="img"
                  aria-label="Checkpoint tape showing Snapshot, Edit 1, Verify failure, Rollback rewind arc, Edit 2, and Verified commit"
                >
                  <line
                    x1="70"
                    y1="88"
                    x2="770"
                    y2="88"
                    stroke="#7B8089"
                    strokeWidth="2.5"
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                  />
                  <line
                    x1="70"
                    y1="88"
                    x2={TICKS[step].x}
                    y2="88"
                    stroke="#111111"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />

                  {step >= 2 && (
                    <g>
                      <path
                        d="M 350 76 C 350 14, 70 14, 70 76"
                        fill="none"
                        stroke="#B91C2E"
                        strokeWidth="2.5"
                        strokeDasharray="6 4"
                        strokeLinecap="round"
                      />
                      <polygon points="70,76 64,64 76,64" fill="#B91C2E" />
                      <text
                        x="210"
                        y="20"
                        textAnchor="middle"
                        fill="#B91C2E"
                        fontSize="13.5"
                        fontFamily="var(--font-note), cursive"
                      >
                        shutil.copy2() restores snapshot
                      </text>
                    </g>
                  )}

                  {TICKS.map((tick, idx) => {
                    const reached = idx <= step;
                    const current = idx === step;
                    const fill = tick.isCheckpoint || tick.isFailure
                      ? "#B91C2E"
                      : reached
                      ? "#111111"
                      : "#F4F1EA";
                    const stroke = tick.isCheckpoint || tick.isFailure ? "#B91C2E" : "#111111";

                    return (
                      <g key={tick.id}>
                        <line
                          x1={tick.x}
                          y1="74"
                          x2={tick.x}
                          y2="102"
                          stroke={stroke}
                          strokeWidth={current ? "3" : "1.75"}
                          strokeLinecap="round"
                        />
                        <rect
                          x={tick.x - 6}
                          y="82"
                          width="12"
                          height="12"
                          rx="2"
                          fill={fill}
                          stroke="#111111"
                          strokeWidth="1.75"
                        />
                        <text
                          x={tick.x}
                          y="126"
                          textAnchor="middle"
                          fill="#111111"
                          fontSize="11.5"
                          fontWeight="600"
                          fontFamily="var(--font-mono), monospace"
                        >
                          {tick.label}
                        </text>
                        <text
                          x={tick.x}
                          y="146"
                          textAnchor="middle"
                          fill={tick.isFailure || tick.isCheckpoint ? "#B91C2E" : "#525760"}
                          fontSize="10.5"
                          fontWeight={tick.isFailure || tick.isCheckpoint ? "600" : "400"}
                          fontFamily="var(--font-body), sans-serif"
                        >
                          {tick.note}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-[rgba(17,17,17,0.16)] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <label
                  htmlFor="recovery-scrubber"
                  className="font-mono-label text-[11px] font-semibold uppercase text-[#525760] shrink-0"
                >
                  Scrub tape
                </label>
                <input
                  id="recovery-scrubber"
                  type="range"
                  min={0}
                  max={TICKS.length - 1}
                  step={1}
                  value={step}
                  onChange={(e) => {
                    setRunning(false);
                    setStep(Number(e.target.value));
                  }}
                  className="w-full accent-[#B91C2E] min-h-[44px] cursor-pointer"
                />
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {TICKS.map((t, i) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setRunning(false);
                      setStep(i);
                    }}
                    className={`min-h-[44px] px-1.5 rounded-[4px] border font-mono-label text-[10.5px] font-medium cursor-pointer transition-colors ${
                      i === step
                        ? "bg-[#111111] text-[#F4F1EA] border-[#111111]"
                        : "bg-[#F4F1EA] text-[#111111] border-[rgba(17,17,17,0.24)] hover:border-[#111111]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="panel-ink ink-slab shadow-[4px_4px_0_#33373E] p-5 h-full flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-[rgba(244,241,234,0.2)] pb-3 mb-4">
                  <span className="font-mono-label font-semibold text-[12px] uppercase text-[#F4F1EA]">
                    Workspace file tree
                  </span>
                  <span className="font-terminal text-[11.5px] text-[#D2D6DC]">
                    step {step + 1} / {TICKS.length}
                  </span>
                </div>

                <div className="space-y-3" aria-live="off">
                  {active.tree.map((entry) => (
                    <div
                      key={entry.path}
                      className={`p-3 rounded-[6px] border ${
                        entry.tone === "red"
                          ? "bg-[#F4F1EA] text-[#B91C2E] border-[#B91C2E]"
                          : entry.tone === "pencil"
                          ? "bg-[#111111] text-[#F4F1EA] border-dashed border-[#7B8089]"
                          : "bg-[#111111] text-[#F4F1EA] border-[rgba(244,241,234,0.28)]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <code className="font-terminal font-medium text-[12.5px] break-all">
                          {entry.path}
                        </code>
                        <span
                          className={`font-mono-label text-[10px] font-semibold px-1.5 py-0.5 rounded-[3px] ${
                            entry.tone === "red"
                              ? "bg-[#B91C2E] text-[#F4F1EA]"
                              : "bg-[#F4F1EA] text-[#111111]"
                          }`}
                        >
                          {entry.badge}
                        </span>
                      </div>
                      <p className="font-terminal text-[11.5px]">
                        {entry.line}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <p className="mt-4 pt-3 border-t border-[rgba(244,241,234,0.16)] font-note text-[18px] text-[#D2D6DC]">
                drag scrubber left to inspect rollback
              </p>
            </div>
          </div>
        </div>

        {/* Clean Three-Column Specification */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="border-t-[1.5px] border-[#111111] pt-5">
            <h3 className="font-display italic font-medium text-[20px] text-[#111111] mb-3">
              What is snapshotted
            </h3>
            <p className="font-prose text-[15.5px] text-[#111111] mb-2">
              Every local file modified by AgentHarness is backed up on first write to backups/harness_&lt;ts&gt;/ and restored by harness.rollback().
            </p>
            <p className="font-prose text-[14.5px] text-[#525760]">
              Atomic multi_edit also validates all target strings before applying any replacement, and writes to .git/, .env, id_rsa, and .ssh/ are blocked.
            </p>
          </div>

          <div className="border-t-[1.5px] border-[#B91C2E] pt-5">
            <h3 className="font-display italic font-medium text-[20px] text-[#B91C2E] mb-3">
              What is not snapshotted
            </h3>
            <p className="font-prose text-[15.5px] text-[#111111] mb-2">
              Filesystem backups cannot undo external side effects. Outbound HTTP requests, emails, remote git push, or arbitrary shell mutations outside tracked files stay outside rollback scope.
            </p>
            <p className="font-prose text-[14.5px] text-[#525760]">
              If a logical bug passes syntax and configured tests, verification does not catch it automatically.
            </p>
          </div>

          <div className="border-t-[1.5px] border-[#111111] pt-5">
            <h3 className="font-display italic font-medium text-[20px] text-[#111111] mb-3">
              How verification works
            </h3>
            <p className="font-prose text-[15.5px] text-[#111111] mb-2">
              AgentHarness._verify() is deterministic: it runs Python ast.parse() on edited .py files, json.load() on .json files, and project tests if configured. No LLM runs inside this gate.
            </p>
            <p className="font-prose text-[14.5px] text-[#525760]">
              Separately, CodeValidator asks gemini-3.8-flash to generate unittest scripts, and ThinkPartner / GeniusMode uses an LLM for Socratic critique.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
