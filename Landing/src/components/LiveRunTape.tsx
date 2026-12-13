"use client";

import { useState, useEffect } from "react";
import { Pause, Play, RotateCcw, Zap } from "lucide-react";
import ApexFace from "./ApexFace";
import { Doodle } from "./DoodleSprite";
import {
  PHASE_ORDER,
  TAPE_NODES,
  TapePhase,
  buildTapeSnapshot,
} from "../lib/runTapeMachine";

const SHORT_PHASE_LABELS: Record<TapePhase, string> = {
  plan: "Plan",
  snapshot: "Snapshot",
  execute: "Execute",
  failure: "Fail",
  restore: "Restore",
  replan: "Commit",
};

export default function LiveRunTape() {
  const [phaseIdx, setPhaseIdx] = useState<number>(2);
  const [failNodeIdx, setFailNodeIdx] = useState<number>(3);
  const [playing, setPlaying] = useState<boolean>(true);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) setPlaying(false);
    };
    const t = setTimeout(sync, 0);
    mq.addEventListener("change", sync);
    return () => {
      clearTimeout(t);
      mq.removeEventListener("change", sync);
    };
  }, []);

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const interval = setInterval(() => {
      setPhaseIdx((prev) => (prev + 1) % PHASE_ORDER.length);
    }, 2000);
    return () => clearInterval(interval);
  }, [playing, reducedMotion]);

  const phase: TapePhase = PHASE_ORDER[phaseIdx];
  const snap = buildTapeSnapshot(phase, failNodeIdx);

  const handleBreakStep = () => {
    const nextFail = failNodeIdx >= TAPE_NODES.length - 1 ? 1 : failNodeIdx + 1;
    setFailNodeIdx(nextFail);
    setPhaseIdx(PHASE_ORDER.indexOf("failure"));
    setPlaying(false);
  };

  return (
    <div
      className="ink-panel p-5 sm:p-6 bg-[#F4F1EA] text-[#111111]"
      aria-label="Live run tape interactive demonstration"
    >
      {/* Header Row: APEX Face + State + Actions on one clean bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[rgba(17,17,17,0.16)]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-1 border-[1.5px] border-[#111111] rounded-[6px] bg-[#F4F1EA]">
            <ApexFace expression={snap.expression} className="w-9 h-9" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono-label text-[11px] font-semibold uppercase text-[#525760]">
                Live Run Tape
              </span>
              <span
                className={`font-mono-label text-[11px] font-semibold px-2 py-0.5 rounded-[4px] border ${
                  phase === "failure" || phase === "restore"
                    ? "border-[#B91C2E] text-[#B91C2E] bg-[#F4F1EA]"
                    : "border-[#111111] text-[#111111] bg-[#EAE5DA]"
                }`}
              >
                {snap.label}
              </span>
            </div>
            <p className="font-ui text-[13.5px] text-[#33373E] mt-0.5 min-h-[38px] sm:min-h-[20px]">
              {snap.caption}
            </p>
          </div>
        </div>

        {/* Clean compact action group */}
        <div className="flex flex-wrap items-center gap-2">
          {!reducedMotion && (
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3 ink-btn font-mono-label text-[12px] font-medium cursor-pointer"
              aria-pressed={!playing}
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
          )}

          <button
            type="button"
            onClick={handleBreakStep}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 ink-btn border-[#B91C2E] text-[#B91C2E] hover:bg-[#B91C2E] hover:text-[#F4F1EA] font-mono-label text-[12px] font-medium cursor-pointer"
          >
            <Zap size={13} strokeWidth={2} aria-hidden="true" />
            <span>Break a step</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPhaseIdx(0);
              if (!reducedMotion) setPlaying(true);
            }}
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] ink-btn cursor-pointer"
            aria-label="Restart tape loop"
          >
            <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Reduced-Motion 4-Frame Static Storyboard Fallback */}
      {reducedMotion ? (
        <div className="py-4 space-y-3" aria-label="Static 4-frame task run storyboard">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { title: "1. Plan (pencil)", desc: "Task nodes sketch in dashed grey outline.", state: "pending" },
              { title: "2. Snapshot & Execute", desc: "SNAP 02 saved; black ink commits verified steps.", state: "ink" },
              { title: `3. Fail (${TAPE_NODES[failNodeIdx].label})`, desc: "Red pen X marks failure; done() gate blocks exit.", state: "fail" },
              { title: "4. Restore & Re-plan", desc: "Rollback rewinds file edits; alternate path passes.", state: "ink" },
            ].map((frame) => (
              <div
                key={frame.title}
                className={`p-3 rounded-[6px] border ${
                  frame.state === "fail"
                    ? "border-[#B91C2E] bg-[#F4F1EA]"
                    : frame.state === "pending"
                    ? "border-dashed border-[#525760] bg-[#F4F1EA]"
                    : "border-[#111111] bg-[#111111] text-[#F4F1EA]"
                }`}
              >
                <div
                  className={`font-mono-label text-[11px] font-semibold mb-1 ${
                    frame.state === "fail" ? "text-[#B91C2E]" : ""
                  }`}
                >
                  {frame.title}
                </div>
                <p className="font-ui text-[13px]">{frame.desc}</p>
              </div>
            ))}
          </div>
          <p className="font-mono-label text-[11px] text-[#525760]">
            Reduced motion active: showing static storyboard.
          </p>
        </div>
      ) : (
        <>
          {/* Single-Row Clean Segmented Phase Stepper (no awkward 2-row box wrap) */}
          <div
            className="grid grid-cols-3 sm:grid-cols-6 border-b border-[rgba(17,17,17,0.16)]"
            role="tablist"
            aria-label="Run tape phases"
          >
            {PHASE_ORDER.map((pKey, idx) => {
              const active = idx === phaseIdx;
              const isAlert = pKey === "failure" || pKey === "restore";
              return (
                <button
                  key={pKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setPlaying(false);
                    setPhaseIdx(idx);
                  }}
                  className={`min-h-[44px] px-2 text-center font-mono-label text-[11.5px] border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? isAlert
                        ? "border-[#B91C2E] text-[#B91C2E] font-semibold bg-[#EAE5DA]"
                        : "border-[#111111] text-[#111111] font-semibold bg-[#EAE5DA]"
                      : "border-transparent text-[#525760] hover:text-[#111111]"
                  }`}
                >
                  {SHORT_PHASE_LABELS[pKey]}
                </button>
              );
            })}
          </div>

          {/* Spacious Desktop SVG Execution Graph (md and up) */}
          <div className="hidden md:block py-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Task execution graph diagram">
            <svg
              viewBox="0 0 760 166"
              className="w-full h-auto block"
              role="img"
              aria-label={`Live Run Tape graph showing phase ${snap.label} with target node ${TAPE_NODES[failNodeIdx].label}`}
            >
              {/* Pencil dashed planned spine */}
              <path
                d="M 64 84 L 696 84"
                fill="none"
                stroke="#7B8089"
                strokeWidth="2"
                strokeDasharray="6 4"
              />

              {/* Solid committed black ink spine */}
              {snap.committedUpTo >= 0 && (
                <line
                  x1="64"
                  y1="84"
                  x2={64 + snap.committedUpTo * 126}
                  y2="84"
                  stroke="#111111"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}

              {/* Failure rewind arc or re-plan arc */}
              {(phase === "failure" || phase === "restore") && (
                <g>
                  <path
                    d={`M ${64 + failNodeIdx * 126} 50 C ${64 + failNodeIdx * 126} 10, ${Math.max(64, 64 + (failNodeIdx - 1) * 126)} 10, ${Math.max(64, 64 + (failNodeIdx - 1) * 126)} 50`}
                    fill="none"
                    stroke="#B91C2E"
                    strokeWidth="2.5"
                    strokeDasharray={phase === "restore" ? undefined : "5 4"}
                    strokeLinecap="round"
                  />
                  <polygon
                    points={`${Math.max(64, 64 + (failNodeIdx - 1) * 126)},50 ${Math.max(64, 64 + (failNodeIdx - 1) * 126) - 5},39 ${Math.max(64, 64 + (failNodeIdx - 1) * 126) + 5},39`}
                    fill="#B91C2E"
                  />
                  <text
                    x={(64 + failNodeIdx * 126 + Math.max(64, 64 + (failNodeIdx - 1) * 126)) / 2}
                    y="15"
                    textAnchor="middle"
                    fill="#B91C2E"
                    fontSize="13.5"
                    fontFamily="var(--font-note), cursive"
                  >
                    {phase === "failure" ? "verify failed" : "rewinding to snapshot"}
                  </text>
                </g>
              )}

              {snap.replanned && (
                <g>
                  <path
                    d={`M ${Math.max(64, 64 + (failNodeIdx - 1) * 126)} 114 C ${Math.max(64, 64 + (failNodeIdx - 1) * 126)} 152, ${Math.min(696, 64 + (failNodeIdx + 1) * 126)} 152, ${Math.min(696, 64 + (failNodeIdx + 1) * 126)} 114`}
                    fill="none"
                    stroke="#111111"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <text
                    x="380"
                    y="156"
                    textAnchor="middle"
                    fill="#33373E"
                    fontSize="12.5"
                    fontFamily="var(--font-display), Georgia, serif"
                    fontStyle="italic"
                  >
                    Alternate path verified in ink
                  </text>
                </g>
              )}

              {/* 6 Interactive Nodes */}
              {TAPE_NODES.map((node, i) => {
                const cx = 64 + i * 126;
                const isFailed = phase === "failure" && i === failNodeIdx;
                const isRewound = phase === "restore" && i >= failNodeIdx;
                const isCommitted = !isFailed && !isRewound && i <= snap.committedUpTo;

                return (
                  <g key={node.id}>
                    {node.snapshotId && phase !== "plan" && (
                      <g transform={`translate(${cx - 26}, 28)`}>
                        <rect width="52" height="16" rx="2" fill="#EAE5DA" stroke="#111111" strokeWidth="1" />
                        <text
                          x="26"
                          y="11.5"
                          textAnchor="middle"
                          fill="#111111"
                          fontSize="8.5"
                          fontWeight="500"
                          fontFamily="var(--font-mono), monospace"
                        >
                          {node.snapshotId}
                        </text>
                      </g>
                    )}

                    <rect
                      x={cx - 54}
                      y="54"
                      width="108"
                      height="56"
                      rx="6"
                      fill={isCommitted ? "#111111" : "#F4F1EA"}
                      stroke={isFailed ? "#B91C2E" : isCommitted ? "#111111" : "#7B8089"}
                      strokeWidth={isFailed ? "2.25" : "1.5"}
                      strokeDasharray={isCommitted || isFailed ? undefined : "5 4"}
                    />

                    <text
                      x={cx}
                      y="77"
                      textAnchor="middle"
                      fill={isCommitted ? "#F4F1EA" : isFailed ? "#B91C2E" : "#111111"}
                      fontSize="11"
                      fontWeight="500"
                      fontFamily="var(--font-mono), monospace"
                    >
                      {node.label}
                    </text>

                    <text
                      x={cx}
                      y="95"
                      textAnchor="middle"
                      fill={isCommitted ? "#D2D6DC" : "#525760"}
                      fontSize="9"
                      fontFamily="var(--font-body), sans-serif"
                    >
                      {node.modelTag}
                    </text>

                    {isCommitted && (
                      <use
                        href="#doodle-hand-tick"
                        x={cx + 34}
                        y="46"
                        width="16"
                        height="16"
                        className="text-[#F4F1EA]"
                      />
                    )}
                    {isFailed && (
                      <use
                        href="#doodle-hand-x"
                        x={cx - 12}
                        y="64"
                        width="24"
                        height="24"
                        className="text-[#B91C2E]"
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Mobile Vertical Graph Stack (under md) */}
          <div className="md:hidden py-4 space-y-2" aria-label="Vertical task execution graph">
            {TAPE_NODES.map((node, i) => {
              const isFailed = phase === "failure" && i === failNodeIdx;
              const isRewound = phase === "restore" && i >= failNodeIdx;
              const isCommitted = !isFailed && !isRewound && i <= snap.committedUpTo;
              return (
                <div
                  key={node.id}
                  className={`p-3 rounded-[6px] border flex items-center justify-between gap-2 ${
                    isFailed
                      ? "border-[#B91C2E] bg-[#F4F1EA] text-[#B91C2E]"
                      : isCommitted
                      ? "border-[#111111] bg-[#111111] text-[#F4F1EA]"
                      : "border-dashed border-[#525760] bg-[#F4F1EA] text-[#525760]"
                  }`}
                >
                  <div>
                    <div className="font-mono-label text-[11.5px] font-medium">{node.label}</div>
                    <div className="font-ui text-[12px]">{node.modelTag}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {node.snapshotId && phase !== "plan" && (
                      <span className="font-mono-label text-[10px] px-1.5 py-0.5 bg-[#EAE5DA] text-[#111111] border border-[#111111] rounded-[3px]">
                        {node.snapshotId}
                      </span>
                    )}
                    {isCommitted && <Doodle id="doodle-hand-tick" className="w-4 h-4 text-[#F4F1EA]" />}
                    {isFailed && <Doodle id="doodle-hand-x" className="w-4 h-4 text-[#B91C2E]" />}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Clean Split Footer Tray (Files Changed + Single-Row Fault Selector) */}
      <div className="pt-3 border-t border-[rgba(17,17,17,0.16)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          className="font-terminal text-[12px] space-y-1 min-h-[78px]"
          aria-live="off"
        >
          {snap.filesChanged.map((item) => (
            <div
              key={item.file}
              className={`px-2.5 py-0.5 border-l-2 ${
                item.status === "failed" || item.status === "reverted"
                  ? "border-[#B91C2E] text-[#B91C2E] font-medium"
                  : item.status === "committed"
                  ? "border-[#111111] text-[#111111] font-medium"
                  : "border-[#7B8089] text-[#525760]"
              }`}
            >
              {item.file}
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
          <span className="font-mono-label text-[10.5px] uppercase text-[#525760]">
            Inject failure at step
          </span>
          <div className="flex items-center gap-1">
            {TAPE_NODES.slice(1).map((n, offset) => {
              const idx = offset + 1;
              const selected = idx === failNodeIdx;
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setFailNodeIdx(idx);
                    setPhaseIdx(PHASE_ORDER.indexOf("failure"));
                    setPlaying(false);
                  }}
                  className={`min-w-[44px] min-h-[44px] rounded-[4px] border font-mono-label text-[12px] font-medium cursor-pointer transition-colors ${
                    selected
                      ? "bg-[#B91C2E] text-[#F4F1EA] border-[#B91C2E]"
                      : "bg-[#F4F1EA] text-[#111111] border-[rgba(17,17,17,0.28)] hover:border-[#111111]"
                  }`}
                  aria-label={`Break step ${n.label}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
