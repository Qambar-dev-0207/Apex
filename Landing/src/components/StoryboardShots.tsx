"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Check, Copy, ExternalLink, Share2, UserPlus } from "lucide-react";
import {
  CONTACT_CREDIT,
  CONTACT_LABEL,
  CONTACT_MARK,
  CONTACT_STAMP,
  getContactRows,
} from "../lib/contact";
import { EVIDENCE_ITEMS, EVIDENCE_META } from "../lib/evidence";
import { useMotionMode } from "../lib/motionMode";
import { REWIND_SCOPE_LINE, getRewindBeat } from "../lib/rewind";
import {
  INSTALL_COMMAND,
  REPO_URL,
  REVERT_LINES,
  SHOTS,
  getShotState,
} from "../lib/shots";
import { getShotSyncState, subscribeShotSync, updateShotSync } from "../lib/shotSyncStore";
import { scrollToShot, subscribeScroll } from "../lib/scrollStore";
import { downloadOwnerVCard, shareOrCopyCommand } from "../lib/touchFeatures";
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
  hero3DActive = false,
  heroSlot,
}: {
  hero3DActive?: boolean;
  heroSlot: React.ReactNode;
}) {
  const { isPortrait, calmMotion } = useMotionMode();
  const checkpointCounterRef = useRef<HTMLSpanElement>(null);
  const revertContainerRef = useRef<HTMLDivElement>(null);
  const evidenceCarouselRef = useRef<HTMLDivElement>(null);

  const [termTab, setTermTab] = useState(0);
  const [termCopied, setTermCopied] = useState(false);
  const [termShared, setTermShared] = useState(false);
  const [barCopied, setBarCopied] = useState(false);
  const [activeEvidenceIdx, setActiveEvidenceIdx] = useState(0);
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const contactRows = useMemo(() => getContactRows(isClient), [isClient]);

  useEffect(() => {
    return subscribeShotSync(() => {
      const sync = getShotSyncState();
      setActiveEvidenceIdx(sync.activeEvidenceIdx);
      const carousel = evidenceCarouselRef.current;
      if (isPortrait && carousel && sync.evidenceManualIdx === null) {
        const cardW = carousel.clientWidth;
        if (cardW > 0) {
          const targetLeft = sync.activeEvidenceIdx * cardW;
          if (Math.abs(carousel.scrollLeft - targetLeft) > cardW * 0.35) {
            carousel.scrollTo({ left: targetLeft, behavior: calmMotion ? "auto" : "smooth" });
          }
        }
      }
    });
  }, [isPortrait, calmMotion]);

  const handleEvidenceCarouselScroll = () => {
    const carousel = evidenceCarouselRef.current;
    if (!carousel || carousel.clientWidth <= 0) return;
    const idx = Math.max(
      0,
      Math.min(
        EVIDENCE_ITEMS.length - 1,
        Math.round(carousel.scrollLeft / carousel.clientWidth)
      )
    );
    updateShotSync({ activeEvidenceIdx: idx, evidenceManualIdx: idx });
  };

  const selectEvidenceSlide = (idx: number) => {
    updateShotSync({ activeEvidenceIdx: idx, evidenceManualIdx: idx });
    const carousel = evidenceCarouselRef.current;
    if (carousel && carousel.clientWidth > 0) {
      carousel.scrollTo({
        left: idx * carousel.clientWidth,
        behavior: calmMotion ? "auto" : "smooth",
      });
    }
  };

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

  const handleShareTerminal = async () => {
    const res = await shareOrCopyCommand(activeTab.cmd);
    if (res === "shared" || res === "copied") {
      setTermShared(true);
      setTimeout(() => setTermShared(false), 1800);
    }
  };

  const handleCopyInstallBar = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_COMMAND);
      setBarCopied(true);
      setTimeout(() => setBarCopied(false), 1800);
    } catch {
      setBarCopied(false);
    }
  };

  const shot01ThumbBar = isPortrait ? (
    <div
      data-thumb-bar="01"
      className="h-[48px] w-full flex items-center gap-2"
    >
      <button
        type="button"
        onClick={() => scrollToShot(7)}
        className="flex-1 h-[48px] px-3 ink-btn-primary font-mono-label text-[14px] font-medium whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <span>Run it locally</span>
        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#B91C2E]" />
      </button>
      <a
        href={REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="flex-1 h-[48px] px-3 ink-btn font-mono-label text-[14px] font-medium whitespace-nowrap flex items-center justify-center gap-1.5"
      >
        <span>Read source</span>
        <ExternalLink size={14} aria-hidden="true" />
      </a>
    </div>
  ) : null;

  const shot08ThumbBar = isPortrait ? (
    <div
      data-thumb-bar="08"
      className="h-[48px] w-full flex items-center gap-2"
    >
      <button
        type="button"
        onClick={handleCopyInstallBar}
        className="flex-1 h-[48px] px-3 ink-btn-primary font-mono-label text-[14px] font-medium whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer"
      >
        {barCopied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        <span>{barCopied ? "Command copied" : "Copy CLI"}</span>
      </button>
      <a
        href={REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="flex-1 h-[48px] px-3 ink-btn font-mono-label text-[14px] font-medium whitespace-nowrap flex items-center justify-center gap-1.5"
      >
        <span>Read source</span>
        <ExternalLink size={14} aria-hidden="true" />
      </a>
    </div>
  ) : null;

  const cardHeadlineClass = isPortrait
    ? "font-display text-[clamp(28px,8vw,34px)] leading-[1.04] text-[#111111]"
    : "font-display text-[clamp(28px,3.6vw,48px)] text-[#111111]";

  const cardBodyClass = isPortrait
    ? "font-prose text-[16px] leading-[1.45] text-[#23252A]"
    : "font-prose text-[13px] text-[#33373E]";

  return (
    <div className="relative z-10 w-full pointer-events-none">
      {/* SHOT 01: COLD OPEN */}
      <ShotFrame shot={SHOTS[0]} isFirst hero3DActive={hero3DActive} bottomActionBar={shot01ThumbBar}>
        {heroSlot}
      </ShotFrame>

      {/* SHOT 02: PLAN + HARNESS WRAP BEAT */}
      <ShotFrame shot={SHOTS[1]}>
        <div
          data-card
          data-card-shot="1"
          className={`w-full ${isPortrait ? "portrait-card-sheet p-3.5 space-y-2" : "max-w-[440px] p-4 sm:p-5 space-y-2.5"} paper-veil`}
        >
          {SHOTS[1].kicker && (
            <p className="font-mono-label text-[14px] sm:text-[11px] font-medium tracking-[0.04em] uppercase text-[#1E3FD8]">
              {SHOTS[1].kicker}
            </p>
          )}
          <div className="shot-mask-line">
            <h2 className={cardHeadlineClass}>
              {isPortrait ? SHOTS[1].mobileHeadline : SHOTS[1].headline}
            </h2>
          </div>
          <div className="shot-mask-line shot-mask-delay-1">
            <p className={cardBodyClass}>
              <SemanticCopy text={isPortrait ? SHOTS[1].mobileSubline : SHOTS[1].subline} />
            </p>
          </div>
          <div
            data-harness-key="true"
            className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-[rgba(20,17,15,0.14)] font-mono-label ${
              isPortrait ? "text-[14px] font-medium" : "text-[11px]"
            } text-[#14110F]`}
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

      {/* SHOT 03: SNAPSHOT */}
      <ShotFrame shot={SHOTS[2]}>
        <div
          data-card
          data-card-shot="2"
          className={`w-full ${isPortrait ? "portrait-card-sheet p-3.5 space-y-2" : "max-w-[440px] p-4 sm:p-5 space-y-2.5"} paper-veil`}
        >
          <span
            ref={checkpointCounterRef}
            className={`inline-block font-mono-label ${
              isPortrait ? "text-[14px]" : "text-[11px]"
            } uppercase px-2 py-0.5 border border-[#8A5A00] bg-[#F5EAD0] text-[#14110F] font-semibold`}
          >
            CHECKPOINT 01 / 04
          </span>
          <div className="shot-mask-line">
            <h2 className={cardHeadlineClass}>
              {isPortrait ? SHOTS[2].mobileHeadline : SHOTS[2].headline}
            </h2>
          </div>
          <div className="shot-mask-line shot-mask-delay-1">
            <p className={cardBodyClass}>
              <SemanticCopy text={isPortrait ? SHOTS[2].mobileSubline : SHOTS[2].subline} />
            </p>
          </div>
        </div>
      </ShotFrame>

      {/* SHOT 04: RUN */}
      <ShotFrame shot={SHOTS[3]}>
        <div
          data-card
          data-card-shot="3"
          className={`w-full ${isPortrait ? "portrait-card-sheet p-3.5 space-y-2" : "max-w-[460px] p-4 sm:p-5 space-y-3"} paper-veil`}
        >
          <div className={`flex flex-wrap items-center gap-2 font-mono-label ${isPortrait ? "text-[14px]" : "text-[11px]"} uppercase`}>
            <span className="border border-[#1E3FD8] bg-[#DCE0EE] px-2 py-0.5 text-[#1B38C2] font-semibold">
              LOCAL — ON DESK
            </span>
            <span className="border border-dashed border-[#6E4BD8] bg-[#E6E2F0] px-2 py-0.5 text-[#5636B8] font-semibold">
              CLOUD — TETHERED
            </span>
          </div>
          <div className="shot-mask-line">
            <h2 className={cardHeadlineClass}>
              {isPortrait ? SHOTS[3].mobileHeadline : SHOTS[3].headline}
            </h2>
          </div>
          <div className="shot-mask-line shot-mask-delay-1">
            <p className={cardBodyClass}>
              <SemanticCopy text={isPortrait ? SHOTS[3].mobileSubline : SHOTS[3].subline} />
            </p>
          </div>
        </div>
      </ShotFrame>

      {/* SHOT 05: FAILURE */}
      <ShotFrame shot={SHOTS[4]}>
        <div
          data-card
          data-card-shot="4"
          className={`w-full ${isPortrait ? "portrait-card-sheet p-3.5 space-y-2" : "max-w-[440px] p-4 sm:p-5 space-y-2.5"} paper-veil border-[#B91C2E]`}
        >
          <div className="shot-mask-line">
            <h2
              className={`font-display ${
                isPortrait ? "text-[clamp(28px,8vw,34px)] leading-[1.04]" : "text-[clamp(30px,3.8vw,50px)]"
              } text-[#B91C2E]`}
            >
              {isPortrait ? SHOTS[4].mobileHeadline : SHOTS[4].headline}
            </h2>
          </div>
          <div className="shot-mask-line shot-mask-delay-1">
            <p className={isPortrait ? "font-prose text-[16px] leading-[1.45] text-[#111111]" : "font-prose text-[13px] text-[#111111]"}>
              <SemanticCopy text={isPortrait ? SHOTS[4].mobileSubline : SHOTS[4].subline} />
            </p>
          </div>
        </div>
      </ShotFrame>

      {/* SHOT 06: REWIND */}
      <ShotFrame shot={SHOTS[5]}>
        <div
          data-card
          data-card-shot="5"
          className={`w-full ${isPortrait ? "portrait-card-sheet p-3.5 space-y-2" : "max-w-[540px] p-4 sm:p-5 space-y-3"} paper-veil`}
        >
          <h2 className={cardHeadlineClass}>
            {isPortrait ? SHOTS[5].mobileHeadline : SHOTS[5].headline}
          </h2>
          <p className={cardBodyClass}>
            <SemanticCopy text={isPortrait ? SHOTS[5].mobileSubline : SHOTS[5].subline} />
          </p>

          <div
            ref={revertContainerRef}
            className={`border border-[rgba(17,17,17,0.2)] bg-[#F4F1EA] divide-y divide-[rgba(17,17,17,0.1)] font-terminal ${
              isPortrait ? "text-[14px] font-medium max-h-[112px] overflow-y-auto overscroll-contain" : "text-[11px] sm:text-[11.5px]"
            }`}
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

          <p className={`font-mono-label ${isPortrait ? "text-[14px] font-medium text-[#33373E]" : "text-[10.5px] text-[#525760]"}`}>
            <SemanticCopy text={REWIND_SCOPE_LINE} />
          </p>
        </div>
      </ShotFrame>

      {/* SHOT 07: EVIDENCE */}
      <ShotFrame shot={SHOTS[6]}>
        <div
          data-card
          data-card-shot="6"
          className={`w-full ${isPortrait ? "portrait-card-sheet p-3.5 space-y-2" : "max-w-[400px] p-4 sm:p-5 space-y-2.5"} paper-veil`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className={isPortrait ? "font-display text-[clamp(28px,8vw,34px)] leading-[1.04] text-[#111111]" : "font-display text-[clamp(26px,3vw,40px)] text-[#111111]"}>
              <SerifWithLiningNumerals text={isPortrait ? SHOTS[6].mobileHeadline : SHOTS[6].headline} />
            </h2>
            <a
              href={`${REPO_URL}${EVIDENCE_META.sourceDocPath}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 min-h-[44px] font-mono-label ${
                isPortrait ? "text-[14px] font-medium" : "text-[11px]"
              } underline underline-offset-4 decoration-[#1E3FD8] text-[#111111] hover:text-[#1E3FD8]`}
            >
              <span>{EVIDENCE_META.sourceDocLabel}</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>

          <p className={cardBodyClass}>
            {isPortrait ? SHOTS[6].mobileSubline : `${EVIDENCE_META.subline}.`}
          </p>

          {/* Portrait Shot 07: Horizontal Swipeable Sheet Carousel synced with 3D fan + pagination dots */}
          {isPortrait && (
            <div className="space-y-2">
              <div
                ref={evidenceCarouselRef}
                onScroll={handleEvidenceCarouselScroll}
                data-evidence-carousel="true"
                className="flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain border border-[rgba(17,17,17,0.2)] bg-[#F4F1EA]"
              >
                {EVIDENCE_ITEMS.map((item) => (
                  <article
                    key={item.id}
                    data-evidence-slide={item.id}
                    className="w-full shrink-0 snap-center p-2.5 space-y-1"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono-label text-[14px] font-medium text-[#525760] tabular-slashed">
                        {item.sheetCode}
                      </span>
                      <span className="font-mono-label text-[15px] font-semibold text-[#13663F] tabular-slashed">
                        {item.figure} {item.label}
                      </span>
                    </div>
                    <p className="font-mono-label text-[14px] font-medium leading-[1.4] text-[#111111]">
                      {item.detail}
                    </p>
                  </article>
                ))}
              </div>
              <div
                role="tablist"
                aria-label="Evidence notebook sheets"
                className="flex items-center justify-center gap-1"
              >
                {EVIDENCE_ITEMS.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={activeEvidenceIdx === idx}
                    aria-label={`Inspect ${item.sheetCode}: ${item.label}`}
                    onClick={() => selectEvidenceSlide(idx)}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
                  >
                    <span
                      className={`block rounded-full transition-all ${
                        activeEvidenceIdx === idx
                          ? "w-5 h-2 bg-[#111111]"
                          : "w-2 h-2 bg-[rgba(17,17,17,0.32)]"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          <details
            data-evidence-details="true"
            className="border-t border-[rgba(17,17,17,0.18)] pt-2"
          >
            <summary
              className={`cursor-pointer font-mono-label ${
                isPortrait ? "text-[14px] min-h-[44px] flex items-center" : "text-[11px] py-1"
              } font-medium uppercase tracking-wide text-[#111111] select-none`}
            >
              {EVIDENCE_META.listToggleLabel}
            </summary>
            <ul className="mt-2 divide-y divide-[rgba(17,17,17,0.14)] border-t border-b border-[rgba(17,17,17,0.2)]">
              {EVIDENCE_ITEMS.map((item, idx) => {
                const isActive = activeEvidenceIdx === idx;
                return (
                  <li
                    key={item.id}
                    data-evidence-row={item.id}
                    data-active-evidence={isActive ? "true" : "false"}
                    className={`py-2 px-1.5 transition-colors flex flex-col gap-0.5 ${
                      isActive ? "bg-[#111111] text-[#F4F1EA]" : "text-[#111111]"
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`font-mono-label ${isPortrait ? "text-[14px] font-medium" : "text-[10.5px]"} opacity-80`}>
                        {item.sheetCode}
                      </span>
                      <span className={`font-mono-label ${isPortrait ? "text-[14px]" : "text-[11.5px]"} font-semibold`}>
                        {item.figure} {item.label}
                      </span>
                    </div>
                    <span
                      className={`font-mono-label ${
                        isPortrait ? "text-[14px] font-medium" : "text-[10.5px]"
                      } ${isActive ? "text-[#EAE5DA]" : "text-[#525760]"}`}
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

      {/* SHOT 08: END CARD */}
      <ShotFrame shot={SHOTS[7]} bottomActionBar={shot08ThumbBar}>
        <div
          data-card
          data-card-shot="7"
          className={`w-full ${isPortrait ? "portrait-card-sheet p-3.5 space-y-2.5" : "max-w-[560px] p-4 sm:p-6 pb-8 md:pb-6 space-y-4"} paper-veil`}
        >
          <div>
            <h2 className={`${isPortrait ? "font-display text-[clamp(28px,8vw,34px)] leading-[1.04]" : "font-display text-[clamp(34px,4vw,52px)]"} text-[#111111] mb-1.5`}>
              {isPortrait ? SHOTS[7].mobileHeadline : SHOTS[7].headline}
            </h2>
            <p className={cardBodyClass}>{isPortrait ? SHOTS[7].mobileSubline : SHOTS[7].subline}</p>
          </div>

          <div className="bg-[#111111] text-[#F4F1EA] rounded-[4px] border border-[#111111] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-[rgba(244,241,234,0.16)]">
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
                    className={`min-h-[44px] sm:min-h-[36px] px-2.5 rounded-[3px] font-mono-label ${
                      isPortrait ? "text-[14px] font-medium" : "text-[11px]"
                    } cursor-pointer transition-colors ${
                      termTab === idx
                        ? "bg-[#F4F1EA] text-[#111111]"
                        : "text-[#D2D6DC] hover:text-[#F4F1EA]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                {isPortrait && (
                  <button
                    type="button"
                    onClick={handleShareTerminal}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-[3px] border border-[rgba(244,241,234,0.28)] font-mono-label text-[14px] font-medium text-[#F4F1EA] cursor-pointer"
                    aria-label="Share setup command"
                  >
                    {termShared ? <Check size={12} aria-hidden="true" /> : <Share2 size={12} aria-hidden="true" />}
                    <span>{termShared ? "Shared" : "Share"}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyTerminal}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-2.5 rounded-[3px] border border-[rgba(244,241,234,0.28)] font-mono-label ${
                    isPortrait ? "text-[14px] font-medium" : "text-[11px]"
                  } text-[#F4F1EA] hover:bg-[#F4F1EA] hover:text-[#111111] cursor-pointer`}
                >
                  {termCopied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                  <span>{termCopied ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>
            <pre
              id="term-tabpanel"
              role="tabpanel"
              aria-labelledby={`term-tab-${activeTab.id}`}
              className={`p-3 font-terminal ${
                isPortrait ? "text-[14px] font-medium leading-[1.45]" : "text-[11.5px] leading-[1.55]"
              } text-[#F4F1EA] whitespace-pre-wrap break-words m-0`}
            >
              <code>{activeTab.cmd}</code>
            </pre>
          </div>

          <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-label ${isPortrait ? "text-[14px] font-medium" : "text-[11.5px]"}`}>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-[44px] sm:min-h-0 underline underline-offset-4 decoration-[#1E3FD8] hover:text-[#1E3FD8]"
            >
              GitHub Repository
            </a>
            <a
              href={`${REPO_URL}/blob/main/README.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-[44px] sm:min-h-0 underline underline-offset-4 decoration-[#1E3FD8] hover:text-[#1E3FD8]"
            >
              README.md
            </a>
            <a
              href={`${REPO_URL}/blob/main/ARCHITECTURE.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-[44px] sm:min-h-0 underline underline-offset-4 decoration-[#1E3FD8] hover:text-[#1E3FD8]"
            >
              ARCHITECTURE.md
            </a>
            <a
              href={`${REPO_URL}/blob/main/docs/EVALUATIONS.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-[44px] sm:min-h-0 underline underline-offset-4 hover:text-[#B91C2E]"
            >
              EVALUATIONS.md
            </a>
          </div>

          {/* Portrait plain DOM contact strip + Save Contact (.vcf) */}
          {isPortrait && (
            <footer className="pt-2 border-t border-[rgba(17,17,17,0.18)] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono-label text-[14px] font-medium text-[#33373E]">{CONTACT_CREDIT}</p>
                <button
                  type="button"
                  onClick={() => downloadOwnerVCard(isClient)}
                  data-save-vcard="true"
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 ink-btn font-mono-label text-[14px] font-medium cursor-pointer"
                >
                  <UserPlus size={14} aria-hidden="true" />
                  <span>Save contact</span>
                </button>
              </div>
              <ul className="space-y-1 font-mono-label text-[14px] font-medium">
                {contactRows.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center gap-2">
                    <span className="text-[#525760] w-16">{row.label}</span>
                    <a
                      href={row.href}
                      target={row.external ? "_blank" : undefined}
                      rel={row.external ? "noreferrer" : undefined}
                      className="inline-flex items-center min-h-[44px] underline underline-offset-4 decoration-[#1E3FD8]"
                    >
                      {row.displayValue}
                    </a>
                  </li>
                ))}
              </ul>
            </footer>
          )}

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
        </div>
      </ShotFrame>
    </div>
  );
}
