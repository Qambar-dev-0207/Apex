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
      { threshold: 0.12 }
    );

    io.observe(el);
    return () => {
      io.disconnect();
      unsub();
    };
  }, [shot.index, isFirst]);

  const isTall = !isStatic && shot.vh > 100;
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
        scrollMarginTop: "0px",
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
            ? "md:sticky md:top-0 md:h-screen"
            : "min-h-full"
        } max-w-[1440px] mx-auto flex flex-col justify-center`}
      >
        {/* Disjoint Inner Stage + Card Grid sitting strictly inside HUD margin bands */}
        <div
          className={`relative z-10 w-full grid grid-cols-1 gap-2 lg:gap-8 items-center ${
            isStageTop || isStageCenter
              ? "lg:grid-cols-1"
              : "lg:grid-cols-12"
          }`}
        >
          {/* Dedicated Stage Cell */}
          <div
            ref={stageRef}
            data-stage="true"
            data-stage-shot={shot.index}
            aria-hidden="true"
            className={`order-1 w-full flex items-center justify-center ${
              isStatic ? "h-auto py-1 lg:h-auto" : "min-h-[150px] h-auto md:h-[26svh]"
            } ${
              isStageTop || isStageCenter
                ? isStatic ? "lg:h-auto" : "lg:h-[44svh]"
                : `lg:col-span-7 ${isStatic ? "lg:h-auto" : "lg:h-[62svh]"} ` + (isStageLeft ? "lg:order-1" : "lg:order-2")
            }`}
          >
            <div className="static-artwork-slot w-full">
              <StaticShotArtwork shotIndex={shot.index} />
            </div>
          </div>

          {/* Card Column */}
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
