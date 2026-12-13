"use client";

import { useEffect, useRef, useState } from "react";
import { scrollStore, subscribeScroll } from "../lib/scrollStore";
import { ShotSpec } from "../lib/shots";
import StaticShotArtwork from "./StaticShotArtwork";

interface ShotFrameProps {
  shot: ShotSpec;
  isFirst?: boolean;
  isStatic?: boolean;
  children: React.ReactNode;
}

export default function ShotFrame({
  shot,
  isFirst = false,
  isStatic = false,
  children,
}: ShotFrameProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(isFirst || isStatic);
  const [instant, setInstant] = useState(isFirst || isStatic);
  const [arrowVisible, setArrowVisible] = useState(isFirst);

  useEffect(() => {
    // Shot 01 renders immediately at initial paint without observer/timer overhead
    if (isFirst) return;
    const el = frameRef.current;
    if (!el) return;

    // Velocity-driven instant jump rule for fast scrolling
    const unsub = subscribeScroll((_p, _v, activeIdx) => {
      if (activeIdx === shot.index) {
        const fast = scrollStore.isHighVelocity;
        setInstant(fast);
        setEntered(true);
      }
    });

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInstant(scrollStore.isHighVelocity);
            setEntered(true);
            setArrowVisible(true);
          }
        }
      },
      { threshold: 0.12 }
    );

    io.observe(el);
    return () => {
      io.disconnect();
      unsub();
    };
  }, [shot.index, isFirst]);

  // Camera-move hand-drawn arrow appears on shot start then gently recedes
  useEffect(() => {
    if (isFirst || !arrowVisible) return;
    const timer = setTimeout(() => {
      setArrowVisible(false);
    }, 2200);
    return () => clearTimeout(timer);
  }, [arrowVisible, entered, isFirst]);

  const borderColor =
    shot.semantic === "failed"
      ? "stroke-[#B91C2E]"
      : shot.semantic === "planned"
      ? "stroke-[#525760]"
      : "stroke-[#111111]";

  const strokeDash = shot.semantic === "planned" ? "6 5" : undefined;

  const isTall = !isStatic && shot.vh > 100;

  return (
    <section
      id={shot.id}
      aria-label={`Shot ${shot.code}: ${shot.title}`}
      data-static={isStatic ? "true" : "false"}
      style={{
        ["--shot-vh" as string]: `${shot.vh}vh`,
        scrollMarginTop: "56px",
      }}
      className="shot-section-frame relative w-full overflow-clip"
    >
      {/* Preserved Nav Anchor ID if mapped */}
      {shot.navId && <span id={shot.navId} className="sr-only" aria-hidden="true" />}

      <div
        ref={frameRef}
        data-frame-active={entered || isStatic ? "true" : "false"}
        data-frame-instant={instant || isStatic ? "true" : "false"}
        className={`shot-inner-frame ${
          isTall
            ? "md:sticky md:top-14 md:h-[calc(100vh-3.5rem)]"
            : "h-full"
        } studio-container flex flex-col justify-between py-4 md:py-5 pb-12`}
      >
        {/* Viewfinder Outer Frame + Crop Marks */}
        <div className="relative flex-1 flex flex-col justify-between p-4 sm:p-8 min-h-0">
          {/* Animated Draw-On SVG Border Frame */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full"
            preserveAspectRatio="none"
            viewBox="0 0 1000 640"
          >
            <rect
              x="2"
              y="2"
              width="996"
              height="636"
              fill="none"
              strokeWidth="1.25"
              strokeDasharray={strokeDash}
              className={`${borderColor} ${strokeDash ? "" : "crop-border-rect"} opacity-35`}
            />
          </svg>

          {/* Viewfinder Corner Crop Marks */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -top-1.5 -left-1.5 w-4 h-4 border-t-2 border-l-2 ${
              shot.semantic === "failed" ? "border-[#B91C2E]" : "border-[#111111]"
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -top-1.5 -right-1.5 w-4 h-4 border-t-2 border-r-2 ${
              shot.semantic === "failed" ? "border-[#B91C2E]" : "border-[#111111]"
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -bottom-1.5 -left-1.5 w-4 h-4 border-b-2 border-l-2 ${
              shot.semantic === "failed" ? "border-[#B91C2E]" : "border-[#111111]"
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -bottom-1.5 -right-1.5 w-4 h-4 border-b-2 border-r-2 ${
              shot.semantic === "failed" ? "border-[#B91C2E]" : "border-[#111111]"
            }`}
          />

          {/* Top Frame Bar: Shot Slug + Transient Camera-Move Arrow */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="font-mono-label text-[11px] uppercase tracking-wider text-[#525760]">
              SHOT {shot.code} / 08 — {shot.title}
            </div>

            <div
              aria-hidden="true"
              className={`flex items-center gap-2 font-mono-label text-[10.5px] uppercase text-[#525760] transition-opacity duration-500 ${
                arrowVisible ? "opacity-100" : "opacity-25"
              }`}
            >
              <svg width="28" height="14" viewBox="0 0 28 14" className="text-[#111111]">
                <path
                  d="M2 10 Q14 2 25 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <path
                  d="M21 3 L26 6 L21 9"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>{shot.cameraMoveLabel}</span>
            </div>
          </div>

          {/* Shot Content Zone (<= 30% occupied on 3D desktop; CSS-pinned static SVG panel in fallback) */}
          <div className="relative z-10 my-auto py-4 space-y-4">
            {children}
            <div className="static-artwork-slot">
              <StaticShotArtwork shotIndex={shot.index} />
            </div>
          </div>

          {/* Caption Under Frame Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[rgba(17,17,17,0.14)]">
            <span
              className={`font-note text-[18px] leading-none ${
                shot.semantic === "failed" ? "text-[#B91C2E]" : "text-[#525760]"
              }`}
            >
              {shot.marginNote}
            </span>
            <span className="font-mono-label text-[10.5px] uppercase text-[#525760]">
              {shot.meta}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
