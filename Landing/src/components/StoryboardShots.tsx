"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import {
  CONTACT_CREDIT,
  CONTACT_LABEL,
  CONTACT_MARK,
  CONTACT_STAMP,
  getContactRows,
} from "../lib/contact";
import { EVIDENCE_ITEMS, EVIDENCE_META } from "../lib/evidence";
import { REWIND_SCOPE_LINE, getRewindBeat } from "../lib/rewind";
import {
  REPO_URL,
  REVERT_LINES,
  SHOTS,
  getShotState,
} from "../lib/shots";
import { getShotSyncState, subscribeShotSync } from "../lib/shotSyncStore";
import { subscribeScroll } from "../lib/scrollStore";
import ShotFrame from "./ShotFrame";
import { SerifWithLiningNumerals } from "./TypographicHelpers";

const TERMINAL_TABS = [
  {
    id: "clone",
    label: "Clone",
    cmd: "git clone https://github.com/Qambar-dev-0207/Apex.git && cd Apex",
  },
  {
    id: "install",
    label: "Install",
    cmd: "pip install -r requirements.txt",
  },
  {
    id: "run",
    label: "Run --tui",
    cmd: "python main.py --tui\n# Or offline local Ollama:\nAPEX_SOVEREIGN=1 python main.py --tui",
  },
] as const;

const SEMANTIC_PATTERN =
  /(\bAgentHarness\._verify\(\)|\bAgentHarness\.done\(\)|\bshutil\.copy2\(\)|\bSyntaxError\b|\bVERIFY FAIL\b|\bREJECTED\b|\bRESTORED\b|\bSNAP 03\b|\bsnapshots\b|\bsnapshot\b|backups\/harness_ts\/|\bverify\b|\bverifies\b|\brestores\b|\bRESTORING\b)/;

function SemanticCopy({ text }: { text: string }) {
  const parts = text.split(SEMANTIC_PATTERN);
  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (
          part === "AgentHarness._verify()" ||
          part === "AgentHarness.done()" ||
          part === "shutil.copy2()" ||
          part === "backups/harness_ts/"
        ) {
          return (
            <span key={idx} className="hl-cobalt">
              {part}
            </span>
          );
        }
        if (part === "SNAP 03" || part === "snapshot" || part === "snapshots") {
          return (
            <span key={idx} className="hl-amber">
              {part}
            </span>
          );
        }
        if (part === "RESTORED" || part === "restores" || part === "verify" || part === "verifies") {
          return (
            <span key={idx} className="hl-green">
              {part}
            </span>
          );
        }
        if (part === "SyntaxError" || part === "VERIFY FAIL" || part === "REJECTED") {
          return (
            <span key={idx} className="hl-red">
              {part}
            </span>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}

const emptySubscribe = () => () => {};

export default function StoryboardShots({
  isStatic = false,
  hero3DActive = false,
  heroSlot,
}: {
  isStatic?: boolean;
  hero3DActive?: boolean;
  heroSlot: React.ReactNode;
}) {
  const checkpointCounterRef = useRef<HTMLSpanElement>(null);
  const revertContainerRef = useRef<HTMLDivElement>(null);

  const [termTab, setTermTab] = useState(0);
  const [termCopied, setTermCopied] = useState(false);
  const [activeEvidenceIdx, setActiveEvidenceIdx] = useState(0);
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const contactRows = useMemo(() => getContactRows(isClient), [isClient]);

  useEffect(() => {
    return subscribeShotSync(() => {
      setActiveEvidenceIdx(getShotSyncState().activeEvidenceIdx);
    });
  }, []);

  // Sync Shot 03 counter (01..04) and Shot 06 revert diff lines purely from scroll progress
  useEffect(() => {
    return subscribeScroll((progress) => {
      const s = getShotState(progress);

      if (checkpointCounterRef.current) {
        let count = 1;
        if (s.activeIndex < 2) count = 1;
        else if (s.activeIndex === 2) count = Math.min(4, Math.max(1, Math.floor(s.localProgress * 4) + 1));
        else count = 4;
        checkpointCounterRef.current.textContent = `CHECKPOINT 0${count} / 04`;
      }

      if (revertContainerRef.current) {
        let stage = 0;
        if (s.activeIndex < 4) stage = 0;
        else if (s.activeIndex === 4) stage = 1;
        else if (s.activeIndex === 5) {
          stage = getRewindBeat(s.localProgress).rowIdx;
        } else {
          stage = 3;
        }
        const rows = revertContainerRef.current.querySelectorAll<HTMLElement>("[data-revert-idx]");
        rows.forEach((row) => {
          const idx = Number(row.dataset.revertIdx ?? "0");
          const active = idx === stage;
          const passed = idx < stage;
          row.dataset.state = active ? "active" : passed ? "passed" : "pending";
        });
      }
    });
  }, []);

  const activeTab = TERMINAL_TABS[termTab] ?? TERMINAL_TABS[0];

  const handleCopyTerminal = async () => {
    try {
      await navigator.clipboard.writeText(activeTab.cmd);
      setTermCopied(true);
      setTimeout(() => setTermCopied(false), 1800);
    } catch {
      setTermCopied(false);
    }
  };

  return (
    <div className="relative z-10 w-full pointer-events-none">
      {/* SHOT 01: COLD OPEN (100vh, Server-rendered fallback HTML crossfades to 3D Top Sheet) */}
      <ShotFrame shot={SHOTS[0]} isFirst isStatic={isStatic} hero3DActive={hero3DActive}>
        {heroSlot}
      </ShotFrame>

      {/* SHOT 02: PLAN + HARNESS WRAP BEAT (120vh) */}
      <ShotFrame shot={SHOTS[1]} isStatic={isStatic}>
        <div data-card data-card-shot="1" className="w-full max-w-[440px] paper-veil p-4 sm:p-5 space-y-2.5">
          {SHOTS[1].kicker && (
            <p className="font-mono-label text-[11px] font-semibold tracking-[0.06em] uppercase text-[#1E3FD8]">
              {SHOTS[1].kicker}
            </p>
          )}
          <div className="shot-mask-line">
            <h2 className="font-display text-[clamp(28px,3.6vw,48px)] text-[#111111]">
              {SHOTS[1].headline}
            </h2>
          </div>
          <div className="shot-mask-line shot-mask-delay-1">
            <p className="font-prose text-[13px] text-[#33373E]">
              <SemanticCopy text={SHOTS[1].subline} />
            </p>
          </div>
          {/* One-time pen-drawn swatch key: ink = agent's work, cobalt = APEX harness */}
          <div
            data-harness-key="true"
            className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-[rgba(20,17,15,0.14)] font-mono-label text-[11px] text-[#14110F]"
          >
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block w-3.5 h-2.5 bg-[#14110F] rounded-[1px]" />
              <span>ink = the agent&apos;s work</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block w-3.5 h-2.5 bg-[#1E3FD8] rounded-[1px]" />
              <span>cobalt = the APEX harness</span>
            </span>
          </div>
        </div>
      </ShotFrame>

      {/* SHOT 03: SNAPSHOT (120vh) */}
      <ShotFrame shot={SHOTS[2]} isStatic={isStatic}>
        <div data-card data-card-shot="2" className="w-full max-w-[440px] paper-veil p-4 sm:p-5 space-y-2.5">
          <span
            ref={checkpointCounterRef}
            className="inline-block font-mono-label text-[11px] uppercase px-2 py-0.5 border border-[#8A5A00] bg-[#F5EAD0] text-[#14110F] font-semibold"
          >
            CHECKPOINT 01 / 04
          </span>
          <div className="shot-mask-line">
            <h2 className="font-display text-[clamp(28px,3.6vw,48px)] text-[#111111]">
              {SHOTS[2].headline}
            </h2>
          </div>
          <div className="shot-mask-line shot-mask-delay-1">
            <p className="font-prose text-[13px] text-[#33373E]">
              <SemanticCopy text={SHOTS[2].subline} />
            </p>
          </div>
        </div>
      </ShotFrame>

      {/* SHOT 04: RUN (120vh) */}
      <ShotFrame shot={SHOTS[3]} isStatic={isStatic}>
        <div data-card data-card-shot="3" className="w-full max-w-[460px] paper-veil p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-2 font-mono-label text-[11px] uppercase">
            <span className="border border-[#1E3FD8] bg-[#DCE0EE] px-2 py-0.5 text-[#1B38C2] font-semibold">
              LOCAL — ON DESK
            </span>
            <span className="border border-dashed border-[#6E4BD8] bg-[#E6E2F0] px-2 py-0.5 text-[#5636B8] font-semibold">
              CLOUD — TETHERED
            </span>
          </div>
          <div className="shot-mask-line">
            <h2 className="font-display text-[clamp(28px,3.6vw,48px)] text-[#111111]">
              {SHOTS[3].headline}
            </h2>
          </div>
          <div className="shot-mask-line shot-mask-delay-1">
            <p className="font-prose text-[13px] text-[#33373E]">
              <SemanticCopy text={SHOTS[3].subline} />
            </p>
          </div>
        </div>
      </ShotFrame>

      {/* SHOT 05: FAILURE (80vh smash cut) */}
      <ShotFrame shot={SHOTS[4]} isStatic={isStatic}>
        <div data-card data-card-shot="4" className="w-full max-w-[440px] paper-veil border-[#B91C2E] p-4 sm:p-5 space-y-2.5">
          <div className="shot-mask-line">
            <h2 className="font-display text-[clamp(30px,3.8vw,50px)] text-[#B91C2E]">
              {SHOTS[4].headline}
            </h2>
          </div>
          <div className="shot-mask-line shot-mask-delay-1">
            <p className="font-prose text-[13px] text-[#111111]">
              <SemanticCopy text={SHOTS[4].subline} />
            </p>
          </div>
        </div>
      </ShotFrame>

      {/* SHOT 06: REWIND (200vh signature moment — bidirectional scroll rollback) */}
      <ShotFrame shot={SHOTS[5]} isStatic={isStatic}>
        <div data-card data-card-shot="5" className="w-full max-w-[540px] paper-veil p-4 sm:p-5 space-y-3">
          <h2 className="font-display text-[clamp(28px,3.6vw,50px)] text-[#111111]">
            {SHOTS[5].headline}
          </h2>
          <p className="font-prose text-[13px] text-[#33373E]">
            <SemanticCopy text={SHOTS[5].subline} />
          </p>

          <div
            ref={revertContainerRef}
            className="border border-[rgba(17,17,17,0.2)] bg-[#F4F1EA] divide-y divide-[rgba(17,17,17,0.1)] font-terminal text-[11px] sm:text-[11.5px]"
          >
            {REVERT_LINES.map((line, i) => (
              <div
                key={line}
                data-revert-idx={i}
                data-state={i === 0 ? "active" : "pending"}
                className={`px-2.5 py-1.5 transition-colors border-l-[3px] ${
                  i === 0
                    ? "border-l-[#B91C2E] data-[state=active]:bg-[#B91C2E] data-[state=active]:text-[#F4F1EA]"
                    : i === 1
                      ? "border-l-[#B91C2E] data-[state=active]:bg-[#14110F] data-[state=active]:text-[#F4F1EA]"
                      : i === 2
                        ? "border-l-[#8A5A00] data-[state=active]:bg-[#1E3FD8] data-[state=active]:text-[#F4F1EA]"
                        : "border-l-[#13663F] data-[state=active]:bg-[#13663F] data-[state=active]:text-[#F4F1EA]"
                } data-[state=passed]:text-[#33373E] data-[state=pending]:text-[#525760]`}
              >
                {line}
              </div>
            ))}
          </div>

          <p className="font-mono-label text-[10.5px] text-[#525760]">
            <SemanticCopy text={REWIND_SCOPE_LINE} />
          </p>
        </div>
      </ShotFrame>

      {/* SHOT 07: EVIDENCE (5 notebook sheets in 3D + shrunk summary card + collapsible SEO/fallback list) */}
      <ShotFrame shot={SHOTS[6]} isStatic={isStatic}>
        <div data-card data-card-shot="6" className="w-full max-w-[400px] paper-veil p-4 sm:p-5 space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-[clamp(26px,3vw,40px)] text-[#111111]">
              <SerifWithLiningNumerals text={SHOTS[6].headline} />
            </h2>
            <a
              href={`${REPO_URL}${EVIDENCE_META.sourceDocPath}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 min-h-[36px] font-mono-label text-[11px] underline underline-offset-4 decoration-[#1E3FD8] text-[#111111] hover:text-[#1E3FD8]"
            >
              <span>{EVIDENCE_META.sourceDocLabel}</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>

          <p className="font-prose text-[12.5px] text-[#33373E]">{EVIDENCE_META.subline}.</p>

          <details
            data-evidence-details="true"
            open={isStatic ? true : undefined}
            className="border-t border-[rgba(17,17,17,0.18)] pt-2"
          >
            <summary className="cursor-pointer font-mono-label text-[11px] font-medium uppercase tracking-wide text-[#111111] select-none py-1">
              {EVIDENCE_META.listToggleLabel}
            </summary>
            <ul className="mt-2 divide-y divide-[rgba(17,17,17,0.14)] border-t border-b border-[rgba(17,17,17,0.2)]">
              {EVIDENCE_ITEMS.map((item, idx) => {
                const isActive = !isStatic && activeEvidenceIdx === idx;
                return (
                  <li
                    key={item.id}
                    data-evidence-row={item.id}
                    data-active-evidence={isActive ? "true" : "false"}
                    className={`py-1.5 px-1.5 transition-colors flex flex-col gap-0.5 ${
                      isActive ? "bg-[#111111] text-[#F4F1EA]" : "text-[#111111]"
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono-label text-[10.5px] opacity-80">
                        {item.sheetCode}
                      </span>
                      <span className="font-mono-label text-[11.5px] font-semibold">
                        {item.figure} {item.label}
                      </span>
                    </div>
                    <span
                      className={`font-mono-label text-[10.5px] ${
                        isActive ? "text-[#EAE5DA]" : "text-[#525760]"
                      }`}
                    >
                      {item.detail}
                    </span>
                  </li>
                );
              })}
            </ul>
          </details>
        </div>
      </ShotFrame>

      {/* SHOT 08: END CARD + TERMINAL SLIP + FILM CREDITS FOOTER (100vh) */}
      <ShotFrame shot={SHOTS[7]} isStatic={isStatic}>
        <div data-card data-card-shot="7" className="w-full max-w-[560px] paper-veil p-4 sm:p-6 pb-8 md:pb-6 space-y-4">
          <div>
            <h2 className="font-display text-[clamp(34px,4vw,52px)] text-[#111111] mb-2">
              {SHOTS[7].headline}
            </h2>
            <p className="font-prose text-[13px] text-[#33373E]">{SHOTS[7].subline}</p>
          </div>

          {/* Taped Terminal Slip */}
          <div className="bg-[#111111] text-[#F4F1EA] rounded-[4px] border border-[#111111] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[rgba(244,241,234,0.16)]">
              <div className="flex items-center gap-1" role="tablist" aria-label="Setup steps">
                {TERMINAL_TABS.map((t, idx) => (
                  <button
                    key={t.id}
                    id={`term-tab-${t.id}`}
                    type="button"
                    role="tab"
                    aria-selected={termTab === idx}
                    aria-controls="term-tabpanel"
                    onClick={() => setTermTab(idx)}
                    className={`min-h-[36px] px-2.5 rounded-[3px] font-mono-label text-[11px] cursor-pointer transition-colors ${
                      termTab === idx
                        ? "bg-[#F4F1EA] text-[#111111]"
                        : "text-[#D2D6DC] hover:text-[#F4F1EA]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCopyTerminal}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-[3px] border border-[rgba(244,241,234,0.28)] font-mono-label text-[11px] text-[#F4F1EA] hover:bg-[#F4F1EA] hover:text-[#111111] cursor-pointer"
              >
                {termCopied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                <span>{termCopied ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <pre
              id="term-tabpanel"
              role="tabpanel"
              aria-labelledby={`term-tab-${activeTab.id}`}
              className="p-3.5 font-terminal text-[11.5px] leading-[1.55] text-[#F4F1EA] whitespace-pre-wrap break-words"
            >
              <code>{activeTab.cmd}</code>
            </pre>
          </div>

          {/* Links */}
          <div className="flex flex-wrap items-center gap-4 font-mono-label text-[11.5px]">
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 decoration-[#1E3FD8] hover:text-[#1E3FD8]"
            >
              GitHub Repository
            </a>
            <a
              href={`${REPO_URL}/blob/main/README.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 decoration-[#1E3FD8] hover:text-[#1E3FD8]"
            >
              README.md
            </a>
            <a
              href={`${REPO_URL}/blob/main/ARCHITECTURE.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 decoration-[#1E3FD8] hover:text-[#1E3FD8]"
            >
              ARCHITECTURE.md
            </a>
            <a
              href={`${REPO_URL}/blob/main/docs/EVALUATIONS.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 hover:text-[#B91C2E]"
            >
              EVALUATIONS.md
            </a>
          </div>

          {/* Hidden Contact DOM Mirror (canvas hidden / screen readers; email populated at runtime) */}
          <div className="sr-only" data-contact-mirror="true">
            <p>{CONTACT_MARK} — {CONTACT_LABEL}</p>
            <p>{CONTACT_CREDIT}</p>
            <p>{CONTACT_STAMP}</p>
            <ul>
              {contactRows.map((row) => (
                <li key={row.id}>
                  <span>{row.label}: </span>
                  <a href={row.href}>{row.displayValue}</a>
                </li>
              ))}
            </ul>
          </div>

          {/* Static/Reduced-Motion Fallback Contact Sheet (only shown visibly when 3D canvas is disabled) */}
          {isStatic && (
            <footer className="pt-3 border-t border-[rgba(17,17,17,0.2)] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono-label text-[11px] uppercase text-[#33373E]">
                <span>{CONTACT_CREDIT}</span>
                <span>{CONTACT_STAMP}</span>
              </div>
              <ul className="space-y-1 font-mono-label text-[11.5px]">
                {contactRows.map((row) => (
                  <li key={row.id} className="flex items-center gap-2">
                    <span className="text-[#525760] w-20">{row.label}</span>
                    <a
                      href={row.href}
                      target={row.external ? "_blank" : undefined}
                      rel={row.external ? "noreferrer" : undefined}
                      className="underline underline-offset-4 hover:text-[#B91C2E]"
                    >
                      {row.displayValue}
                    </a>
                  </li>
                ))}
              </ul>
            </footer>
          )}
        </div>
      </ShotFrame>
    </div>
  );
}
