"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, Menu, Volume2, VolumeX, X } from "lucide-react";
import { REPO_URL, SHOT_NAV_ITEMS, SHOTS, clamp01, getShotState } from "../lib/shots";
import { useMotionMode } from "../lib/motionMode";
import {
  getEffectiveProgress,
  scrollStore,
  scrollToShot,
  setDebugProgress,
  subscribeScroll,
} from "../lib/scrollStore";
import { penAudio } from "../lib/penAudio";
import { REWIND_HUD_RESTORED, REWIND_HUD_RESTORING, getRewindBeat } from "../lib/rewind";
import { getShotSyncState, subscribeShotSync } from "../lib/shotSyncStore";
import { HandNoteText } from "./TypographicHelpers";

const READABLE_SHOT_NAMES = [
  "Cold Open",
  "Plan",
  "Snapshot",
  "Run",
  "Failure",
  "Rewind",
  "Evidence",
  "End Card",
] as const;

const SHORT_MOVE_LABELS = [
  "SLOW PUSH",
  "ORBIT + TILT",
  "ORBIT LEFT 2S",
  "ORBIT RIGHT",
  "PUNCH IN",
  "ORBIT BACK 3S",
  "ELEVATE + FAN",
  "ORBIT SETTLE",
] as const;

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, "0");
}

/**
 * Formats HH:MM:SS:FF at 24fps purely from scroll progress.
 * Shots 01-05 advance 00:00:00:00 -> 00:00:22:12.
 * Shot 06 (Rewind) counts backward smoothly back to SNAP 03 (00:00:12:00).
 * Shots 07-08 resume forward to 00:00:40:00.
 */
function formatHudTimecode(rawProgress: number): string {
  const p = clamp01(rawProgress);
  const s = getShotState(p);
  const fps = 24;
  let totalSeconds = 0;

  if (s.activeIndex <= 4) {
    // 0 .. 0.5625 -> 0 .. 22.5s
    totalSeconds = (p / SHOTS[4].end) * 22.5;
  } else if (s.activeIndex === 5) {
    // Rewind counts backward from 22.5s down to 12.0s
    totalSeconds = 22.5 - s.localProgress * 10.5;
  } else {
    // Archive & End Card 22.5s -> 40.0s
    const startP = SHOTS[6].start;
    const norm = (p - startP) / Math.max(0.0001, 1 - startP);
    totalSeconds = 22.5 + clamp01(norm) * 17.5;
  }

  const totalFrames = Math.max(0, Math.round(totalSeconds * fps));
  const ff = totalFrames % fps;
  const secsAll = Math.floor(totalFrames / fps);
  const ss = secsAll % 60;
  const mm = Math.floor(secsAll / 60) % 60;
  const hh = Math.floor(secsAll / 3600);
  return `${pad2(hh)}:${pad2(mm)}:${pad2(ss)}:${pad2(ff)}`;
}

function getCheckpointCounter(progress: number): number {
  const s = getShotState(progress);
  if (s.activeIndex < 2) return 1;
  if (s.activeIndex === 2) {
    return Math.min(4, Math.max(1, Math.floor(s.localProgress * 4) + 1));
  }
  return 4;
}

export default function StoryboardHUD() {
  const { isPortrait } = useMotionMode();
  const [activeIndex, setActiveIndex] = useState(0);
  const [inLetterbox, setInLetterbox] = useState(false);
  const [shot06Restored, setShot06Restored] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [debugVal, setDebugVal] = useState(0);

  const railFillDesktopRef = useRef<HTMLDivElement>(null);
  const railFillMobileRef = useRef<HTMLDivElement>(null);
  const timecodeRef = useRef<HTMLSpanElement>(null);
  const portraitTimecodeRef = useRef<HTMLSpanElement>(null);
  const ckptRef = useRef<HTMLSpanElement>(null);
  const topLetterboxRef = useRef<HTMLDivElement>(null);
  const bottomLetterboxRef = useRef<HTMLDivElement>(null);
  const blRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search);
      if (params.get("debug") === "1") {
        setDebugMode(true);
        (window as unknown as { __APEX_SET_DEBUG_PROGRESS__?: (v: number | null) => void }).__APEX_SET_DEBUG_PROGRESS__ = (
          v: number | null
        ) => {
          if (v === null) {
            setDebugProgress(null);
          } else {
            setDebugVal(v);
            setDebugProgress(v);
          }
        };
      }
    });

    let lastIdx = -1;
    let lastBurn = false;
    const unsub = subscribeScroll((progress, _vel, idx) => {
      if (railFillDesktopRef.current) {
        railFillDesktopRef.current.style.transform = `scaleY(${progress})`;
      }
      if (railFillMobileRef.current) {
        railFillMobileRef.current.style.transform = `scaleY(${progress})`;
      }
      const tc = formatHudTimecode(progress);
      if (timecodeRef.current) {
        timecodeRef.current.textContent = tc;
      }
      if (portraitTimecodeRef.current) {
        portraitTimecodeRef.current.textContent = tc;
      }
      if (ckptRef.current) {
        const ckpt = getCheckpointCounter(progress);
        ckptRef.current.textContent = `CKPT 0${ckpt}`;
      }

      const { letterboxRatio, activeIndex: shotIdx, localProgress } = getShotState(progress);
      if (topLetterboxRef.current && bottomLetterboxRef.current) {
        topLetterboxRef.current.style.transform = `scaleY(${letterboxRatio})`;
        bottomLetterboxRef.current.style.transform = `scaleY(${letterboxRatio})`;
      }
      // Crossfade Shot 01 handwritten caption out before Shot 02's card sweeps through bottom-left
      if (blRef.current) {
        let capOp = 1;
        if (shotIdx === 0) {
          capOp = clamp01((0.5 - localProgress) / 0.25);
        } else if (shotIdx === 1) {
          capOp = clamp01((localProgress - 0.06) / 0.16);
        }
        blRef.current.style.opacity = String(capOp);
      }
      const nextRestored = shotIdx === 5 ? getRewindBeat(localProgress).restored : false;
      setShot06Restored((prev) => (prev === nextRestored ? prev : nextRestored));

      const nextBurn = letterboxRatio > 0.25;
      if (nextBurn !== lastBurn) {
        lastBurn = nextBurn;
        setInLetterbox(nextBurn);
      }

      if (idx !== lastIdx) {
        if (lastIdx !== -1) {
          penAudio.playScratch();
        }
        lastIdx = idx;
        setActiveIndex(idx);
      }
    });

    const unsubSync = subscribeShotSync(() => {
      const next = getShotSyncState().shot06Restored;
      setShot06Restored((prev) => (prev === next ? prev : next));
    });

    return () => {
      cancelAnimationFrame(rafId);
      delete (window as unknown as { __APEX_SET_DEBUG_PROGRESS__?: (v: number | null) => void })
        .__APEX_SET_DEBUG_PROGRESS__;
      unsubSync();
      unsub();
    };
  }, []);

  const currentShot = SHOTS[activeIndex] ?? SHOTS[0];
  const moveLabel = SHORT_MOVE_LABELS[activeIndex] ?? "WIDE LOCK";

  const handleDebugChange = (val: number) => {
    setDebugVal(val);
    setDebugProgress(val);
  };

  // Burn-in token flips for top slate + bottom captions when Shot 05-06 dark letterbox bars are active
  const burnText = inLetterbox ? "text-[#F4F1EA]" : "text-[#111111]";
  const burnTextMuted = inLetterbox
    ? "text-[rgba(244,241,234,0.78)]"
    : "text-[rgba(17,17,17,0.75)]";

  return (
    <>
      {/* Shot 05-06 Dark Letterbox Bars sitting strictly inside HUD top/bottom bands */}
      <div
        ref={topLetterboxRef}
        aria-hidden="true"
        style={{ transform: "scaleY(0)" }}
        className="fixed top-[52px] left-0 right-0 h-[58px] md:h-[78px] bg-[#111111] origin-top z-30 pointer-events-none"
      />
      <div
        ref={bottomLetterboxRef}
        aria-hidden="true"
        style={{ transform: "scaleY(0)" }}
        className="fixed bottom-0 left-0 right-0 h-[48px] md:h-[68px] bg-[#111111] origin-bottom z-30 pointer-events-none"
      />

      {/* Portrait (< 0.85 aspect): single top matte strip so card content stays clear; nothing at bottom */}
      {isPortrait ? (
        <div
          aria-hidden="true"
          className={`fixed top-[52px] left-0 right-0 h-[56px] z-20 pointer-events-none border-b transition-colors duration-150 ${
            inLetterbox ? "bg-[#111111] border-[rgba(244,241,234,0.16)]" : "bg-[#F4F1EA] border-[rgba(17,17,17,0.12)]"
          }`}
        />
      ) : null}

      {/* Unified CSS Grid HUD Shell in Outer Margin Band */}
      <div
        data-hud-root="true"
        data-burn-in={inLetterbox ? "true" : "false"}
        className="fixed inset-0 z-40 pointer-events-none grid w-full"
        style={{
          gridTemplateRows: "52px auto 1fr auto",
          gridTemplateColumns: "minmax(0, auto) minmax(0, 1fr) minmax(0, auto)",
          gridTemplateAreas: `
            "header header header"
            "tl     .      tr"
            ".      .      rail"
            "bl     .      br"
          `,
          paddingBottom: "max(24px, env(safe-area-inset-bottom))",
        }}
      >
        {/* Top Bar Header */}
        <header
          data-hud-item="header"
          style={{
            gridArea: "header",
            paddingLeft: "max(24px, env(safe-area-inset-left))",
            paddingRight: "max(24px, env(safe-area-inset-right))",
          }}
          className="pointer-events-auto h-[52px] flex items-center justify-between gap-4 bg-[#F4F1EA] border-b border-[rgba(17,17,17,0.18)]"
        >
          <button
            type="button"
            onClick={() => scrollToShot(0)}
            className="inline-flex items-center gap-2 min-h-[44px] font-display text-[24px] tracking-tight text-[#111111] cursor-pointer"
          >
            <span>APEX</span>
            <span className="inline-flex items-center gap-1.5 font-mono-label text-[12px] md:text-[13px] font-medium uppercase tabular-slashed text-[rgba(17,17,17,0.75)]">
              <span aria-hidden="true" className="inline-block w-1.5 h-1.5 rounded-full bg-[#1E3FD8]" />
              {isPortrait ? "agent harness" : "/ AGENT HARNESS"}
            </span>
          </button>

          {/* Preserved Desktop Nav Links (cobalt indicator underline on active) */}
          {!isPortrait && (
            <nav aria-label="Primary storyboard navigation" className="hidden lg:flex items-center gap-5">
              {SHOT_NAV_ITEMS.map((item) => {
                const isActive = activeIndex === item.shotIndex;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => scrollToShot(item.shotIndex)}
                    className={`relative inline-flex items-center min-h-[44px] px-1 font-mono-label text-[13px] font-medium cursor-pointer transition-colors ${
                      isActive
                        ? "text-[#14110F] underline underline-offset-4 decoration-2 decoration-[#1E3FD8]"
                        : "text-[rgba(17,17,17,0.72)] hover:text-[#14110F]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Utilities (No "Reduce effects" button; portrait exposes SFX + Links + GitHub in menu sheet) */}
          <div className="flex items-center gap-2">
            {!isPortrait && (
              <button
                type="button"
                onClick={() => {
                  const next = penAudio.toggle();
                  setSoundOn(next);
                }}
                aria-pressed={soundOn}
                aria-label={soundOn ? "SFX ON — mute pen scratch sound" : "SFX OFF — enable pen scratch sound"}
                className={`hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-2.5 rounded-[4px] border font-mono-label text-[13px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  soundOn
                    ? "border-[#111111] bg-[#111111] text-[#F4F1EA]"
                    : "border-[rgba(17,17,17,0.28)] text-[rgba(17,17,17,0.76)] hover:text-[#111111]"
                }`}
              >
                {soundOn ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />}
                <span>{soundOn ? "SFX ON" : "SFX OFF"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className={`${
                isPortrait ? "inline-flex" : "lg:hidden inline-flex"
              } items-center justify-center min-w-[44px] min-h-[44px] text-[#111111] cursor-pointer`}
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>

          {/* Menu Sheet (five sections, GitHub, and SFX toggle) */}
          {mobileMenuOpen && (
            <div
              data-mobile-menu-sheet="true"
              className={`${
                isPortrait ? "flex" : "lg:hidden flex"
              } fixed top-[52px] left-0 right-0 border-b border-[rgba(17,17,17,0.2)] bg-[#F4F1EA] px-6 py-3 flex-col gap-1 z-50`}
            >
              {SHOT_NAV_ITEMS.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => {
                    scrollToShot(item.shotIndex);
                    setMobileMenuOpen(false);
                  }}
                  className="flex items-center justify-between min-h-[44px] px-2 font-mono-label text-[13px] font-medium text-[#111111] border-b border-[rgba(17,17,17,0.08)]"
                >
                  <span>{item.label}</span>
                  <span className="tabular-slashed text-[rgba(17,17,17,0.72)]">
                    SHOT 0{item.shotIndex + 1}
                  </span>
                </button>
              ))}
              <div className="flex items-center justify-between gap-3 pt-2">
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-2 font-mono-label text-[13px] font-medium underline underline-offset-4 decoration-[#1E3FD8] text-[#111111]"
                >
                  <span>GitHub</span>
                  <ExternalLink size={14} aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const next = penAudio.toggle();
                    setSoundOn(next);
                  }}
                  aria-pressed={soundOn}
                  className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[4px] border font-mono-label text-[13px] font-medium cursor-pointer ${
                    soundOn
                      ? "border-[#111111] bg-[#111111] text-[#F4F1EA]"
                      : "border-[rgba(17,17,17,0.28)] text-[#111111]"
                  }`}
                >
                  {soundOn ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />}
                  <span>{soundOn ? "SFX ON" : "SFX OFF"}</span>
                </button>
              </div>
            </div>
          )}
        </header>

        {/* Full Outer Viewfinder Border (~25% opacity ink) + Zero-Offset 4 Corner Crop Marks */}
        <div
          aria-hidden="true"
          style={{
            gridRow: "2 / 5",
            gridColumn: "1 / 4",
            marginTop: "4px",
            marginLeft: "max(24px, env(safe-area-inset-left))",
            marginRight: "max(24px, env(safe-area-inset-right))",
            borderColor: inLetterbox ? "rgba(244, 241, 234, 0.28)" : "rgba(17, 17, 17, 0.25)",
          }}
          className="relative border pointer-events-none"
        >
          <span
            className={`absolute top-0 left-0 w-3.5 h-3.5 border-t-2 border-l-2 ${
              inLetterbox ? "border-[#F4F1EA]" : "border-[#111111]"
            }`}
          />
          <span
            className={`absolute top-0 right-0 w-3.5 h-3.5 border-t-2 border-r-2 ${
              inLetterbox ? "border-[#F4F1EA]" : "border-[#111111]"
            }`}
          />
          <span
            className={`absolute bottom-0 left-0 w-3.5 h-3.5 border-b-2 border-l-2 ${
              inLetterbox ? "border-[#F4F1EA]" : "border-[#111111]"
            }`}
          />
          <span
            className={`absolute bottom-0 right-0 w-3.5 h-3.5 border-b-2 border-r-2 ${
              inLetterbox ? "border-[#F4F1EA]" : "border-[#111111]"
            }`}
          />
        </div>

        {/* TOP-LEFT SLATE + Story-Aware Alert */}
        <div
          data-hud-item="tl"
          key={currentShot.code}
          style={{
            gridArea: "tl",
            paddingTop: "10px",
            paddingLeft: "max(36px, calc(env(safe-area-inset-left) + 12px))",
          }}
          className="hud-shot-fade self-start justify-self-start flex flex-col gap-0.5 pointer-events-none md:pt-[10px]"
        >
          <div className={`font-mono-label text-[22px] md:text-[28px] leading-none font-medium tabular-slashed ${burnText}`}>
            {currentShot.code} / 08
          </div>
          <div className="flex flex-row items-baseline gap-2.5 md:flex-col md:items-start md:gap-0.5">
            <div className={`font-mono-label text-[13px] leading-tight font-medium uppercase tracking-[0.06em] whitespace-nowrap ${burnTextMuted}`}>
              {currentShot.title}
            </div>
            {activeIndex >= 2 && activeIndex <= 3 && (
              <span
                className={`inline-flex items-center gap-1.5 font-mono-label text-[13px] leading-tight font-medium uppercase tabular-slashed whitespace-nowrap border-b-2 border-[#FFC94A] pb-[1px] ${burnTextMuted}`}
              >
                <span aria-hidden="true" className="inline-block w-1.5 h-1.5 rounded-full bg-[#FFC94A] border border-[#8A5A00]" />
                <span ref={ckptRef}>CKPT 0{getCheckpointCounter(getEffectiveProgress())}</span>
              </span>
            )}
            {activeIndex === 4 && (
              <span
                className={`inline-flex items-center gap-1.5 font-mono-label text-[13px] leading-tight font-medium uppercase tracking-wide whitespace-nowrap border-b-2 ${
                  inLetterbox ? "border-[#FF6B7A]" : "border-[#B91C2E]"
                } pb-[1px] ${burnText}`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block w-1.5 h-1.5 rounded-full ${inLetterbox ? "bg-[#FF6B7A]" : "bg-[#B91C2E]"}`}
                />
                <span>VERIFY FAILED</span>
              </span>
            )}
            {activeIndex === 5 && (
              <span
                data-hud-rewind-status={shot06Restored ? "restored" : "restoring"}
                className={`inline-flex items-center gap-1.5 font-mono-label text-[13px] leading-tight font-medium uppercase tracking-wide tabular-slashed whitespace-nowrap border-b-2 pb-[1px] ${
                  shot06Restored
                    ? inLetterbox
                      ? "border-[#7BE0A1]"
                      : "border-[#1F9D63]"
                    : inLetterbox
                      ? "border-[#FF6B7A]"
                      : "border-[#B91C2E]"
                } ${burnText}`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block w-1.5 h-1.5 rounded-full ${
                    shot06Restored
                      ? "bg-[#1F9D63]"
                      : inLetterbox
                        ? "bg-[#FF6B7A]"
                        : "bg-[#B91C2E]"
                  }`}
                />
                <span>{shot06Restored ? REWIND_HUD_RESTORED : REWIND_HUD_RESTORING}</span>
              </span>
            )}
          </div>
        </div>

        {/* TOP-RIGHT: Camera Move (desktop/landscape) OR Shot-06 Timecode Only (portrait) */}
        <div
          data-hud-item="tr"
          style={{
            gridArea: "tr",
            paddingTop: "14px",
            paddingRight: "max(32px, calc(env(safe-area-inset-right) + 12px))",
          }}
          className="flex items-center gap-2 self-start justify-self-end pointer-events-none"
        >
          {isPortrait ? (
            activeIndex === 5 ? (
              <span
                data-portrait-timecode="true"
                className={`font-mono-label text-[13px] font-medium tabular-slashed flex items-baseline gap-1.5 ${burnText}`}
              >
                <span ref={portraitTimecodeRef}>
                  {formatHudTimecode(getEffectiveProgress())}
                </span>
                <span className={`text-[11px] ${burnTextMuted}`}>24 FPS</span>
              </span>
            ) : null
          ) : (
            <span className="hidden md:inline-flex items-center gap-2">
              <svg
                width="28"
                height="14"
                viewBox="0 0 28 14"
                aria-hidden="true"
                className={burnText}
              >
                <path
                  d="M2 10 Q14 2 25 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  d="M21 3 L26 6 L21 9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className={`font-mono-label text-[13px] font-medium uppercase tabular-slashed ${burnTextMuted}`}>
                {moveLabel}
              </span>
            </span>
          )}
        </div>

        {/* RIGHT-EDGE RAIL */}
        <div
          style={{
            gridArea: "rail",
            paddingRight: "max(18px, calc(env(safe-area-inset-right) + 4px))",
          }}
          className="self-center justify-self-end flex items-center"
        >
          {/* Portrait (<0.85 aspect): thin progress line on right edge only, no tick labels */}
          {isPortrait ? (
            <div
              data-hud-item="rail-mobile"
              aria-hidden="true"
              className="relative w-[2px] h-[120px] bg-[rgba(17,17,17,0.2)] overflow-hidden"
            >
              <div
                ref={railFillMobileRef}
                style={{ transform: `scaleY(${getEffectiveProgress()})` }}
                className="w-full h-full bg-[#111111] origin-top"
              />
            </div>
          ) : (
            <nav
              data-hud-item="rail"
              aria-label="Storyboard shot timeline"
              className="hidden md:flex relative pointer-events-auto flex-col justify-center"
            >
            {/* Continuous Pen Progress Line Behind Ticks */}
            <div
              aria-hidden="true"
              className="absolute right-[2px] top-[14px] bottom-[14px] w-[2px] bg-[rgba(17,17,17,0.2)]"
            >
              <div
                ref={railFillDesktopRef}
                style={{ transform: `scaleY(${getEffectiveProgress()})` }}
                className="w-full h-full bg-[#111111] origin-top"
              />
            </div>

            {SHOTS.map((shot, idx) => {
              const active = activeIndex === idx;
              const readable = READABLE_SHOT_NAMES[idx] ?? shot.title;
              return (
                <button
                  key={shot.id}
                  type="button"
                  onClick={() => {
                    if (scrollStore.debugOverride !== null) {
                      setDebugProgress(shot.start + 0.01);
                      setDebugVal(shot.start + 0.01);
                    }
                    scrollToShot(idx);
                  }}
                  aria-label={`Go to shot ${idx + 1}: ${readable}`}
                  aria-current={active ? "step" : undefined}
                  className="hud-rail-btn group relative flex items-center justify-end gap-1.5 h-[32px] pointer-coarse:h-[44px] min-w-[32px] pointer-coarse:min-w-[44px] pr-1 font-mono-label font-medium tabular-slashed cursor-pointer"
                >
                  {/* Name revealed to the left on hover or keyboard focus without expanding rail rect */}
                  <span className="hud-rail-label pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 whitespace-nowrap transition-opacity duration-150 font-mono-label text-[13px] font-medium uppercase text-[#111111] bg-[#F4F1EA]/95 px-1.5">
                    {readable}
                  </span>

                  {/* Active number (13px, unboxed, tabular slashed-zero) */}
                  {active && (
                    <span className="font-mono-label text-[13px] font-medium text-[#111111] tabular-slashed">
                      {shot.code}
                    </span>
                  )}

                  {/* Short / longer tick mark (zero boxes) */}
                  <span
                    aria-hidden="true"
                    className={`block h-[2px] transition-all duration-150 ${
                      active ? "w-4 bg-[#111111]" : "w-2.5 bg-[rgba(17,17,17,0.68)] group-hover:bg-[#111111]"
                    }`}
                  />
                </button>
              );
            })}
          </nav>
          )}
        </div>

        {/* BOTTOM-LEFT & BOTTOM-RIGHT HUD (landscape / desktop ONLY — portrait bottom stays completely free) */}
        {!isPortrait && (
          <>
            <div
              ref={blRef}
              data-hud-item="bl"
              style={{
                gridArea: "bl",
                paddingBottom: "4px",
                paddingLeft: "max(36px, calc(env(safe-area-inset-left) + 12px))",
              }}
              className="hidden md:flex self-end justify-self-start pointer-events-none"
            >
              <span className={`font-note text-[20px] leading-tight font-medium tabular-slashed ${burnText}`}>
                <HandNoteText text={currentShot.marginNote} />
              </span>
            </div>

            <div
              data-hud-item="br"
              style={{
                gridArea: "br",
                paddingBottom: "4px",
                paddingRight: "max(36px, calc(env(safe-area-inset-right) + 12px))",
              }}
              className={`self-end justify-self-end whitespace-nowrap flex items-baseline gap-2 pointer-events-none font-mono-label font-medium tabular-slashed ${burnText}`}
            >
              <span ref={timecodeRef} className="text-[14px] md:text-[15px] tracking-tight">
                00:00:00:00
              </span>
              <span className={`text-[13px] ${burnTextMuted}`}>24 FPS</span>
            </div>
          </>
        )}
      </div>

      {/* ?debug=1 Progress Scrubber Bar */}
      {debugMode && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 paper-veil px-4 py-2 flex flex-col gap-2 w-[min(94vw,560px)]">
          <div className="flex items-center gap-3">
            <span className="font-mono-label text-[13px] font-medium uppercase text-[#111111] shrink-0 tabular-slashed">
              DEBUG p={debugVal.toFixed(3)}
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={debugVal}
              onChange={(e) => handleDebugChange(parseFloat(e.target.value))}
              aria-label="Debug scroll progress scrubber"
              className="flex-1 accent-[#111111]"
            />
            <button
              type="button"
              onClick={() => setDebugProgress(null)}
              className="font-mono-label text-[13px] font-medium px-2 py-1 border border-[#111111] cursor-pointer"
            >
              LIVE
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {SHOTS.map((shot) => {
              const mid = Number(((shot.start + shot.end) * 0.5).toFixed(3));
              return (
                <button
                  key={shot.code}
                  type="button"
                  onClick={() => {
                    handleDebugChange(mid);
                    scrollToShot(shot.index);
                  }}
                  className={`px-2 py-0.5 font-mono-label text-[13px] font-medium border cursor-pointer tabular-slashed ${
                    activeIndex === shot.index
                      ? "bg-[#111111] text-[#F4F1EA] border-[#111111]"
                      : "bg-[#F4F1EA] text-[#111111] border-[rgba(17,17,17,0.28)]"
                  }`}
                >
                  {shot.code}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
