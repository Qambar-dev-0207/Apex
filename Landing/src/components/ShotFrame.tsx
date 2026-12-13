"use client";

import { useEffect, useRef, useState } from "react";
import { scrollStore, subscribeScroll } from "../lib/scrollStore";
import { registerStageElement } from "../lib/stageStore";
import { ShotSpec } from "../lib/shots";
import StaticShotArtwork from "./StaticShotArtwork";

interface ShotFrameProps {
  shot: ShotSpec;
  isFirst?: boolean;
  isStatic?: boolean;
  hero3DActive?: boolean;
  children: React.ReactNode;
}

export default function ShotFrame({
  shot,
  isFirst = false,
  isStatic = false,
  hero3DActive = false,
  children,
}: ShotFrameProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(isFirst || isStatic);
  const [instant, setInstant] = useState(isFirst || isStatic);
  const [arrowVisible, setArrowVisible] = useState(isFirst);

  useEffect(() => {
    if (window.innerWidth < 768) return;
    registerStageElement(shot.index, stageRef.current);
    return () => registerStageElement(shot.index, null);
  }, [shot.index]);

  useEffect(() => {
    if (isFirst) return;
    const el = frameRef.current;
    if (!el) return;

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

  // Deterministic two-column CSS Grid on >=1024px; stage-on-top (~46svh) + card below on <1024px
  const isStageLeft = shot.stage === "left";
  const isStageCenter = shot.stage === "center";
  const isStageTop = shot.stage === "top";

  return (
    <section
      id={shot.id}
      aria-label={`Shot ${shot.code}: ${shot.title}`}
      data-static={isStatic ? "true" : "false"}
      style={{
        ["--shot-vh" as string]: `${shot.vh}vh`,
        scrollMarginTop: "56px",
      }}
      className="shot-section-frame relative w-full overflow-clip pointer-events-none"
    >
      {shot.navId && <span id={shot.navId} className="sr-only" aria-hidden="true" />}

      <div
        ref={frameRef}
        data-frame-active={entered || isStatic ? "true" : "false"}
        data-frame-instant={instant || isStatic ? "true" : "false"}
        className={`shot-inner-frame ${
          isTall
            ? "lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)]"
            : "min-h-full"
        } studio-container flex flex-col justify-between py-3 md:py-4 pb-10`}
      >
        <div className="relative flex-1 flex flex-col justify-between p-3 sm:p-6 min-h-0">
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
            className={`pointer-events-none absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 ${
              shot.semantic === "failed" ? "border-[#B91C2E]" : "border-[#111111]"
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 ${
              shot.semantic === "failed" ? "border-[#B91C2E]" : "border-[#111111]"
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 ${
              shot.semantic === "failed" ? "border-[#B91C2E]" : "border-[#111111]"
            }`}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 ${
              shot.semantic === "failed" ? "border-[#B91C2E]" : "border-[#111111]"
            }`}
          />

          {/* Top Frame Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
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

          {/* Dedicated Disjoint CSS Grid: [data-stage] & [data-card] never share pixels */}
          <div
            className={`relative z-10 flex-1 min-h-0 my-2 grid grid-cols-1 gap-4 lg:gap-8 items-center ${
              isStageTop || isStageCenter
                ? "lg:grid-cols-1"
                : "lg:grid-cols-12"
            }`}
          >
            {/* 3D/SVG Dedicated Stage Cell (always on top below 1024px, left or right >= 1024px) */}
            <div
              ref={stageRef}
              data-stage
              data-stage-shot={shot.index}
              aria-hidden="true"
              className={`order-1 h-[36svh] min-h-[180px] max-h-[46svh] w-full flex items-center justify-center ${
                isStageTop || isStageCenter
                  ? "lg:h-[46svh]"
                  : isStageLeft
                  ? "lg:col-span-7 lg:order-1 lg:h-full lg:max-h-[70svh]"
                  : "lg:col-span-7 lg:order-2 lg:h-full lg:max-h-[70svh]"
              }`}
            >
              <div className="static-artwork-slot w-full">
                <StaticShotArtwork shotIndex={shot.index} />
              </div>
            </div>

            {/* Card Column (crossfades to 0 in Shot 01 once 3D Hero Sheet is ready; sr-only h1/p stays in DOM) */}
            <div
              className={`order-2 min-w-0 w-full flex ${
                hero3DActive && isFirst ? "pointer-events-none" : "pointer-events-auto"
              } ${
                isStageTop || isStageCenter
                  ? "justify-center"
                  : isStageLeft
                  ? "lg:col-span-5 lg:order-2 lg:justify-end"
                  : "lg:col-span-5 lg:order-1 lg:justify-start"
              }`}
            >
              {isFirst ? (
                <>
                  <div
                    data-hero-fallback-wrapper
                    aria-hidden={hero3DActive ? "true" : undefined}
                    inert={hero3DActive ? true : undefined}
                    style={{ transitionDuration: "300ms" }}
                    className={`w-full transition-opacity ${
                      hero3DActive ? "opacity-0 pointer-events-none" : "opacity-100"
                    }`}
                  >
                    {children}
                  </div>
                  {hero3DActive && (
                    <div className="sr-only">
                      <h1>
                        Checks its work.
                        <br />
                        Undoes its mistakes.
                      </h1>
                      <p>{shot.subline}</p>
                    </div>
                  )}
                </>
              ) : (
                children
              )}
            </div>
          </div>

          {/* Caption Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[rgba(17,17,17,0.14)] shrink-0">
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
