"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, Volume2, VolumeX, X } from "lucide-react";
import {
  SHOT_NAV_ITEMS,
  SHOTS,
  formatTimecode,
  getShotState,
} from "../lib/shots";
import {
  getEffectiveProgress,
  scrollStore,
  scrollToShot,
  setDebugProgress,
  subscribeScroll,
} from "../lib/scrollStore";
import { penAudio } from "../lib/penAudio";

interface StoryboardHUDProps {
  reduceEffects: boolean;
  onToggleReduceEffects: () => void;
}

export default function StoryboardHUD({
  reduceEffects,
  onToggleReduceEffects,
}: StoryboardHUDProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [debugMode, setDebugMode] = useState(false);
  const [debugVal, setDebugVal] = useState(0);

  const progressBarRef = useRef<HTMLDivElement>(null);
  const timecodeRef = useRef<HTMLSpanElement>(null);
  const topLetterboxRef = useRef<HTMLDivElement>(null);
  const bottomLetterboxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search);
      if (params.get("debug") === "1") {
        setDebugMode(true);
      }
    });

    let lastIdx = -1;
    const unsub = subscribeScroll((progress, _vel, idx) => {
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${progress})`;
      }
      if (timecodeRef.current) {
        timecodeRef.current.textContent = formatTimecode(progress);
      }
      const { letterboxRatio } = getShotState(progress);
      if (topLetterboxRef.current && bottomLetterboxRef.current) {
        topLetterboxRef.current.style.transform = `scaleY(${letterboxRatio})`;
        bottomLetterboxRef.current.style.transform = `scaleY(${letterboxRatio})`;
      }
      if (idx !== lastIdx) {
        if (lastIdx !== -1) {
          penAudio.playScratch();
        }
        lastIdx = idx;
        setActiveIndex(idx);
      }
    });

    return () => {
      cancelAnimationFrame(rafId);
      unsub();
    };
  }, []);

  const currentShot = SHOTS[activeIndex] ?? SHOTS[0];

  const handleDebugChange = (val: number) => {
    setDebugVal(val);
    setDebugProgress(val);
  };

  return (
    <>
      {/* 2.39:1 Letterbox Matte Bars for Shot 05 Failure Smash Cut (driven purely from scroll) */}
      <div
        ref={topLetterboxRef}
        aria-hidden="true"
        style={{ transform: "scaleY(0)" }}
        className="fixed top-0 left-0 right-0 h-[11vh] bg-[#111111] origin-top z-30 pointer-events-none"
      />
      <div
        ref={bottomLetterboxRef}
        aria-hidden="true"
        style={{ transform: "scaleY(0)" }}
        className="fixed bottom-0 left-0 right-0 h-[11vh] bg-[#111111] origin-bottom z-30 pointer-events-none"
      />

      {/* Top Pen-Line Progress Hairline */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[2.5px] bg-[rgba(17,17,17,0.12)] z-50 pointer-events-none"
      >
        <div
          ref={progressBarRef}
          style={{ transform: `scaleX(${getEffectiveProgress()})` }}
          className="h-full w-full bg-[#111111] origin-left"
        />
      </div>

      {/* Persistent Storyboard Top Header */}
      <header className="fixed top-[2.5px] left-0 right-0 z-40 bg-[#F4F1EA]/92 border-b border-[rgba(17,17,17,0.16)]">
        <div className="studio-container h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => scrollToShot(0)}
            className="inline-flex items-center gap-2 min-h-[44px] font-display text-[24px] tracking-tight text-[#111111] cursor-pointer"
          >
            <span>APEX</span>
            <span className="font-mono-label text-[10px] uppercase text-[#525760]">
              / REEL 01
            </span>
          </button>

          {/* Preserved Nav Items mapped directly to Storyboard Shots 02, 04, 06, 07, 08 */}
          <nav aria-label="Primary storyboard navigation" className="hidden lg:flex items-center gap-5">
            {SHOT_NAV_ITEMS.map((item) => {
              const isActive = activeIndex === item.shotIndex;
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => scrollToShot(item.shotIndex)}
                  className={`relative inline-flex items-center gap-1.5 min-h-[44px] font-mono-label text-[11.5px] cursor-pointer transition-colors ${
                    isActive ? "text-[#111111] font-semibold" : "text-[#525760] hover:text-[#111111]"
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#B91C2E]"
                    />
                  )}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Utilities: Reduce Effects + Pen Sound Toggle + Mobile Menu */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleReduceEffects}
              aria-pressed={reduceEffects}
              className="inline-flex items-center min-h-[40px] px-2.5 rounded-[4px] border border-[rgba(17,17,17,0.22)] font-mono-label text-[10.5px] text-[#111111] hover:bg-[#EAE5DA] cursor-pointer"
            >
              <span className="md:hidden">Static mode: ON</span>
              <span className="hidden md:inline">
                {reduceEffects ? "Static mode: ON" : "Reduce effects"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = penAudio.toggle();
                setSoundOn(next);
              }}
              aria-pressed={soundOn}
              aria-label={soundOn ? "SFX ON — mute pen scratch sound" : "SFX OFF — enable pen scratch sound"}
              className={`hidden sm:inline-flex items-center gap-1 min-h-[40px] px-2.5 rounded-[4px] border font-mono-label text-[10.5px] cursor-pointer transition-colors ${
                soundOn
                  ? "border-[#111111] bg-[#111111] text-[#F4F1EA]"
                  : "border-[rgba(17,17,17,0.22)] text-[#525760] hover:text-[#111111]"
              }`}
            >
              {soundOn ? <Volume2 size={13} aria-hidden="true" /> : <VolumeX size={13} aria-hidden="true" />}
              <span>{soundOn ? "SFX ON" : "SFX OFF"}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle storyboard navigation"
              className="lg:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] text-[#111111] cursor-pointer"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[rgba(17,17,17,0.16)] bg-[#F4F1EA] px-4 py-3 flex flex-col gap-1">
            {SHOT_NAV_ITEMS.map((item) => (
              <button
                key={item.href}
                type="button"
                onClick={() => {
                  scrollToShot(item.shotIndex);
                  setMobileMenuOpen(false);
                }}
                className="flex items-center justify-between min-h-[44px] px-2 font-mono-label text-[12px] text-[#111111] border-b border-[rgba(17,17,17,0.08)]"
              >
                <span>{item.label}</span>
                <span className="text-[#525760]">SHOT 0{item.shotIndex + 1}</span>
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Bottom-Left HUD: Current Shot Readout */}
      <div className="fixed bottom-3 sm:bottom-4 left-3 sm:left-4 md:left-8 z-40 pointer-events-none">
        <div className="paper-veil px-2.5 sm:px-3 py-1 sm:py-1.5 font-mono-label text-[10px] sm:text-[11px] uppercase text-[#111111]">
          SHOT {currentShot.code}/08 — {currentShot.title}
        </div>
      </div>

      {/* Bottom-Right HUD: Film Timecode Driven Purely by Progress */}
      <div className="fixed bottom-3 sm:bottom-4 right-3 sm:right-4 md:right-8 z-40 pointer-events-none flex items-center gap-3">
        <div className="paper-veil px-2.5 sm:px-3 py-1 sm:py-1.5 font-mono-label text-[10px] sm:text-[11px] text-[#111111] tabular-nums">
          <span ref={timecodeRef}>00:00:00</span>
          <span className="hidden sm:inline text-[#525760] ml-2">24FPS</span>
        </div>
      </div>

      {/* Right-Edge Filmstrip: 8 Clickable Shot Thumbnails */}
      <aside
        aria-label="Storyboard shot filmstrip"
        className="hidden md:flex fixed right-3 lg:right-5 top-1/2 -translate-y-1/2 z-40 flex-col gap-1"
      >
        {SHOTS.map((shot) => {
          const active = activeIndex === shot.index;
          const isFailure = shot.index === 4;
          return (
            <button
              key={shot.id}
              type="button"
              onClick={() => {
                if (scrollStore.debugOverride !== null) {
                  setDebugProgress(shot.start + 0.01);
                  setDebugVal(shot.start + 0.01);
                }
                scrollToShot(shot.index);
              }}
              aria-label={`Jump to Shot ${shot.code}: ${shot.title}`}
              aria-current={active ? "step" : undefined}
              className="group relative flex items-center justify-end min-w-[44px] min-h-[26px] pr-1 cursor-pointer"
            >
              <span className="hidden group-hover:inline-block mr-2 font-mono-label text-[10px] uppercase bg-[#F4F1EA] border border-[rgba(17,17,17,0.22)] px-1.5 py-0.5 text-[#111111]">
                {shot.code} {shot.title}
              </span>
              <span
                className={`w-7 h-[18px] border flex items-center justify-center font-mono-label text-[9px] transition-all ${
                  active
                    ? isFailure
                      ? "bg-[#B91C2E] text-[#F4F1EA] border-[#B91C2E]"
                      : "bg-[#111111] text-[#F4F1EA] border-[#111111]"
                    : "bg-[#F4F1EA]/90 text-[#525760] border-[rgba(17,17,17,0.3)] group-hover:border-[#111111]"
                }`}
              >
                {shot.code}
              </span>
            </button>
          );
        })}
      </aside>

      {/* ?debug=1 Progress Scrubber Bar for Phase 1-2 Inspection */}
      {debugMode && (
        <div className="fixed bottom-14 left-1/2 -translate-x-1/2 z-50 paper-veil px-4 py-2.5 flex flex-col gap-2 w-[min(94vw,560px)]">
          <div className="flex items-center gap-3">
            <span className="font-mono-label text-[10.5px] uppercase text-[#111111] shrink-0">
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
              className="font-mono-label text-[10px] px-2 py-1 border border-[#111111] cursor-pointer"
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
                  className={`px-2 py-0.5 font-mono-label text-[10px] border cursor-pointer ${
                    activeIndex === shot.index
                      ? "bg-[#111111] text-[#F4F1EA] border-[#111111]"
                      : "bg-[#F4F1EA] text-[#111111] border-[rgba(17,17,17,0.25)]"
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
