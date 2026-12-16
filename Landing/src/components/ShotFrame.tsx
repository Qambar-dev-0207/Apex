"use client";

import { useEffect, useRef, useState } from "react";
import { useMotionMode } from "../lib/motionMode";
import { scrollStore, subscribeScroll } from "../lib/scrollStore";
import { registerStageElement } from "../lib/stageStore";
import { ShotSpec } from "../lib/shots";

interface ShotFrameProps {
  shot: ShotSpec;
  isFirst?: boolean;
  hero3DActive?: boolean;
  bottomActionBar?: React.ReactNode;
  children: React.ReactNode;
}

export default function ShotFrame({
  shot,
  isFirst = false,
  hero3DActive = false,
  bottomActionBar,
  children,
}: ShotFrameProps) {
  const { isPortrait, calmMotion } = useMotionMode();
  const frameRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [entered, setEntered] = useState(isFirst || calmMotion);
  const [instant, setInstant] = useState(isFirst || calmMotion);
  const [isActivePortrait, setIsActivePortrait] = useState(isFirst);

  useEffect(() => {
    if (isPortrait) {
      registerStageElement(shot.index, null);
      return;
    }
    registerStageElement(shot.index, stageRef.current);
    return () => registerStageElement(shot.index, null);
  }, [shot.index, isPortrait]);

  useEffect(() => {
    if (isPortrait) {
      return subscribeScroll((_p, _v, activeIdx) => {
        const match = activeIdx === shot.index;
        setIsActivePortrait((prev) => (prev === match ? prev : match));
        if (match) {
          setInstant(true);
          setEntered(true);
        }
      });
    }

    if (isFirst || calmMotion) return;
    const el = frameRef.current;
    if (!el) return;

    const unsub = subscribeScroll((_p, _v, activeIdx) => {
      if (activeIdx === shot.index) {
        setInstant(scrollStore.isHighVelocity);
        setEntered(true);
      }
    });

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInstant(scrollStore.isHighVelocity);
            setEntered(true);
          }
        }
      },
      { threshold: 0.1 }
    );

    io.observe(el);
    return () => {
      io.disconnect();
      unsub();
    };
  }, [shot.index, isFirst, isPortrait, calmMotion]);

  const runwaySvh = isPortrait ? shot.mobileVh : shot.vh;
  const isTall = !isPortrait && shot.vh > 100;
  const isStageLeft = shot.stage === "left";
  const isStageCenter = shot.stage === "center";
  const isStageTop = shot.stage === "top";

  // In portrait mobile, DOM bottom sheet stays visible (since <Html transform> is disabled on mobile)
  const hideDesktopHeroFallback = hero3DActive && isFirst && !isPortrait;

  if (isPortrait) {
    return (
      <section
        id={shot.id}
        aria-label={`Shot ${shot.code}: ${shot.title}`}
        style={{
          ["--shot-vh" as string]: `${runwaySvh}svh`,
          scrollMarginTop: "0px",
        }}
        className="shot-section-frame relative w-full overflow-clip pointer-events-none"
      >
        {shot.navId && <span id={shot.navId} className="sr-only" aria-hidden="true" />}

        {/* Fixed Bottom-Sheet Slot: guarantees zero card-to-card collisions across 520svh portrait runway */}
        <div
          ref={frameRef}
          data-frame-active={isActivePortrait ? "true" : "false"}
          data-frame-instant="true"
          aria-hidden={!isActivePortrait ? "true" : undefined}
          inert={!isActivePortrait ? true : undefined}
          style={{
            paddingLeft: "max(16px, env(safe-area-inset-left))",
            paddingRight: "max(24px, calc(env(safe-area-inset-right) + 14px))",
            paddingBottom: "max(10px, env(safe-area-inset-bottom))",
            transition: calmMotion ? "none" : "opacity 160ms ease-out",
          }}
          className={`fixed bottom-0 left-0 right-0 z-30 flex flex-col gap-2 ${
            isActivePortrait ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
          }`}
        >
          {children}
          {bottomActionBar}
        </div>
      </section>
    );
  }

  return (
    <section
      id={shot.id}
      aria-label={`Shot ${shot.code}: ${shot.title}`}
      style={{
        ["--shot-vh" as string]: `${runwaySvh}svh`,
        scrollMarginTop: "0px",
      }}
      className="shot-section-frame relative w-full overflow-clip pointer-events-none"
    >
      {shot.navId && <span id={shot.navId} className="sr-only" aria-hidden="true" />}

      <div
        ref={frameRef}
        data-frame-active={entered || calmMotion ? "true" : "false"}
        data-frame-instant={instant || calmMotion ? "true" : "false"}
        className={`shot-inner-frame ${
          isTall
            ? "md:sticky md:top-0 md:h-[100svh]"
            : "min-h-full"
        } max-w-[1440px] mx-auto flex flex-col justify-center`}
      >
        {/* Landscape / Desktop 12-Column Stage + Card Grid */}
        <div
          className={`relative z-10 w-full grid grid-cols-1 gap-2 lg:gap-8 items-center ${
            isStageTop || isStageCenter ? "lg:grid-cols-1" : "lg:grid-cols-12"
          }`}
        >
          <div
            ref={stageRef}
            data-stage="true"
            data-stage-shot={shot.index}
            aria-hidden="true"
            className={`order-1 w-full flex items-center justify-center min-h-[150px] h-auto md:h-[26svh] ${
              isStageTop || isStageCenter
                ? "lg:h-[44svh]"
                : "lg:col-span-7 lg:h-[62svh] " + (isStageLeft ? "lg:order-1" : "lg:order-2")
            }`}
          />

          <div
            className={`order-2 min-w-0 w-full flex ${
              hideDesktopHeroFallback ? "pointer-events-none" : "pointer-events-auto"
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
                  aria-hidden={hideDesktopHeroFallback ? "true" : undefined}
                  inert={hideDesktopHeroFallback ? true : undefined}
                  style={{ transitionDuration: "300ms" }}
                  className={`w-full transition-opacity ${
                    hideDesktopHeroFallback ? "opacity-0 pointer-events-none" : "opacity-100"
                  }`}
                >
                  {children}
                </div>
                {hideDesktopHeroFallback && (
                  <div className="sr-only">
                    <p>{shot.kicker}</p>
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
      </div>
    </section>
  );
}
