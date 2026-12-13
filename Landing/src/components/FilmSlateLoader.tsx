"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  computeRealLoadProgress,
  getLoadState,
  startFontAndAssetPreload,
  subscribeLoadState,
  updateLoadMilestone,
} from "../lib/loadCoordinator";
import { penAudio } from "../lib/penAudio";
import { scrollStore } from "../lib/scrollStore";

interface StrokeDef {
  id: string;
  d: string;
  weight: number;
}

// Normalized single-line strokes writing: PROD "APEX", REEL "01", SCENE "01 / 08", TAKE "01"
const SLATE_STROKES: readonly StrokeDef[] = [
  // PROD: "APEX"
  { id: "a1", d: "M 122 174 L 132 146 L 142 174", weight: 1.3 },
  { id: "a2", d: "M 125 164 L 139 164", weight: 0.5 },
  { id: "p1", d: "M 152 174 L 152 146 C 167 146 168 162 152 162", weight: 1.2 },
  { id: "e1", d: "M 188 146 L 173 146 L 173 174 L 189 174", weight: 1.2 },
  { id: "e2", d: "M 173 160 L 185 160", weight: 0.5 },
  { id: "x1", d: "M 197 146 L 214 174", weight: 0.8 },
  { id: "x2", d: "M 214 146 L 197 174", weight: 0.8 },
  // REEL: "01"
  { id: "r0", d: "M 88 214 C 77 214 77 240 88 240 C 99 240 99 214 88 214", weight: 1.2 },
  { id: "r1", d: "M 105 220 L 112 214 L 112 240", weight: 0.8 },
  // SCENE: "01 / 08"
  { id: "s0", d: "M 171 215 C 162 215 162 239 171 239 C 180 239 180 215 171 215", weight: 1.1 },
  { id: "s1", d: "M 186 220 L 192 215 L 192 239", weight: 0.7 },
  { id: "ssl", d: "M 205 240 L 215 214", weight: 0.7 },
  { id: "s0b", d: "M 228 215 C 219 215 219 239 228 239 C 237 239 237 215 228 215", weight: 1.1 },
  {
    id: "s8",
    d: "M 248 215 C 241 215 241 226 248 227 C 256 228 256 239 248 239 C 240 239 240 228 248 227 C 255 226 255 215 248 215",
    weight: 1.4,
  },
  // TAKE: "01"
  { id: "t0", d: "M 304 214 C 293 214 293 240 304 240 C 315 240 315 214 304 214", weight: 1.2 },
  { id: "t1", d: "M 322 220 L 329 214 L 329 240", weight: 0.8 },
];

const TOTAL_WEIGHT = SLATE_STROKES.reduce((acc, s) => acc + s.weight, 0);
const STROKE_RANGES = (() => {
  let cursor = 0;
  return SLATE_STROKES.map((s) => {
    const start = cursor / TOTAL_WEIGHT;
    cursor += s.weight;
    const end = cursor / TOTAL_WEIGHT;
    return { ...s, start, end };
  });
})();

function easeInOutSine(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return -(Math.cos(Math.PI * x) - 1) / 2;
}

const SEEN_KEY = "apex_slate_seen";

interface FilmSlateLoaderProps {
  isStaticMode: boolean;
}

type LoaderPhase = "loading" | "pen-exit" | "snap" | "turning" | "done";

export default function FilmSlateLoader({ isStaticMode }: FilmSlateLoaderProps) {
  const [phase, setPhase] = useState<LoaderPhase>("loading");
  const [percentVal, setPercentVal] = useState(0);
  const [showSkip, setShowSkip] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const slateStageRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const armRef = useRef<SVGGElement>(null);
  const penGroupRef = useRef<SVGGElement>(null);
  const barFillRef = useRef<HTMLDivElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const pathRefs = useRef<(SVGPathElement | null)[]>([]);

  const phaseRef = useRef<LoaderPhase>("loading");
  const visualProgRef = useRef(0);
  const minDurationMsRef = useRef(1800);
  const reducedMotionRef = useRef(false);
  const returningRef = useRef(false);
  const startTimeRef = useRef<number | null>(null);
  const finishTriggeredRef = useRef(false);

  // Immediately clear the SSR boot placeholder so hydrated FilmSlateLoader replaces it in the same frame
  useLayoutEffect(() => {
    const ssrNode = document.getElementById("apex-ssr-boot");
    if (ssrNode) ssrNode.remove();

    try {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches || isStaticMode;
      reducedMotionRef.current = reduced;
      const seen = sessionStorage.getItem(SEEN_KEY) === "1";
      returningRef.current = seen;
      if (reduced) {
        minDurationMsRef.current = 120;
      } else if (seen) {
        minDurationMsRef.current = 500;
      } else {
        minDurationMsRef.current = 1800;
      }
    } catch {
      minDurationMsRef.current = isStaticMode ? 120 : 1800;
    }

    startFontAndAssetPreload();
  }, [isStaticMode]);

  // Lock document scroll & stop Lenis cleanly while the loader is active
  useEffect(() => {
    if (phase === "done") return;

    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    window.scrollTo(0, 0);

    const stopInterval = window.setInterval(() => {
      if (scrollStore.lenis) {
        scrollStore.lenis.stop();
      }
    }, 40);

    return () => {
      window.clearInterval(stopInterval);
      document.documentElement.style.overflow = prevOverflow || "";
      if (scrollStore.lenis) {
        scrollStore.lenis.start();
      }
    };
  }, [phase]);

  const finishAndExit = useCallback(() => {
    if (finishTriggeredRef.current) return;
    finishTriggeredRef.current = true;

    try {
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {}

    // Under prefers-reduced-motion, no WebGL, or Reduce effects: static slate with <= 200ms fade, no pen
    if (reducedMotionRef.current || isStaticMode) {
      if (armRef.current) armRef.current.style.transform = "rotate(0deg)";
      if (counterRef.current) counterRef.current.textContent = "100";
      if (barFillRef.current) barFillRef.current.style.transform = "scaleX(1)";
      setPercentVal(100);
      phaseRef.current = "turning";
      setPhase("turning");
      window.setTimeout(() => {
        phaseRef.current = "done";
        setPhase("done");
        updateLoadMilestone({ loaderFinished: true, introUnlocked: true });
      }, 160);
      return;
    }

    // 1. Lift and exit the 2D SVG pen
    phaseRef.current = "pen-exit";
    setPhase("pen-exit");
    if (penGroupRef.current) {
      penGroupRef.current.style.transition = "transform 130ms cubic-bezier(0.16,1,0.3,1), opacity 120ms ease";
      penGroupRef.current.style.opacity = "0";
      penGroupRef.current.setAttribute("transform", "translate(375, 110) rotate(36)");
    }

    // 2. Stepped 24fps 2-frame clapper snap (~42ms/frame = 84ms total) + 2-frame paper flash + micro-shake
    window.setTimeout(() => {
      phaseRef.current = "snap";
      setPhase("snap");

      // Step frame 1 (0ms)
      if (armRef.current) armRef.current.style.transform = "rotate(-10deg)";
      if (flashRef.current) flashRef.current.style.opacity = "0.62";
      if (slateStageRef.current) slateStageRef.current.style.transform = "translate(-3px, 3px)";

      // Step frame 2 (42ms = 1/24s) -> shut + clack
      window.setTimeout(() => {
        if (armRef.current) armRef.current.style.transform = "rotate(0deg)";
        if (flashRef.current) flashRef.current.style.opacity = "0.28";
        if (slateStageRef.current) slateStageRef.current.style.transform = "translate(2px, -2px)";
        penAudio.playSlateClack();
      }, 42);

      // Step frame 3 (84ms = 2/24s) -> settle flash & shake, start page-turn away
      window.setTimeout(() => {
        if (flashRef.current) flashRef.current.style.opacity = "0";
        if (slateStageRef.current) slateStageRef.current.style.transform = "translate(0px, 0px)";
        phaseRef.current = "turning";
        setPhase("turning");

        // Reveal live desk and unlock Shot 01 intro only after turn completes
        window.setTimeout(() => {
          phaseRef.current = "done";
          setPhase("done");
          updateLoadMilestone({ loaderFinished: true, introUnlocked: true });
        }, 320);
      }, 84);
    }, 130);
  }, [isStaticMode]);

  // Allow any key or click after 1000ms to skip cleanly (and show "SKIP" hint at 2000ms)
  useEffect(() => {
    if (phase === "done") return;

    const mountTs = performance.now();
    const skipHintTimer = window.setTimeout(() => {
      if (phaseRef.current === "loading") setShowSkip(true);
    }, 2000);

    const handleInteract = (e: Event) => {
      penAudio.markUserGesture();
      if (phaseRef.current !== "loading") return;
      if (performance.now() - mountTs < 1000) return;

      if (e instanceof KeyboardEvent) {
        if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      }

      // Snap remaining strokes complete before finishing cleanly
      pathRefs.current.forEach((p) => {
        if (p) {
          p.style.opacity = "1";
          p.style.strokeDashoffset = "0";
        }
      });
      if (counterRef.current) counterRef.current.textContent = "100";
      if (barFillRef.current) barFillRef.current.style.transform = "scaleX(1)";
      setPercentVal(100);
      finishAndExit();
    };

    window.addEventListener("keydown", handleInteract);
    window.addEventListener("pointerdown", handleInteract);
    return () => {
      window.clearTimeout(skipHintTimer);
      window.removeEventListener("keydown", handleInteract);
      window.removeEventListener("pointerdown", handleInteract);
    };
  }, [phase, finishAndExit]);

  // Main requestAnimationFrame loop driving stroke-dashoffset + getPointAtLength() tip sync
  useEffect(() => {
    if (phase !== "loading") return;

    let rafId = 0;
    let lastAriaPct = -1;
    let latestState = getLoadState();
    const unsub = subscribeLoadState((s) => {
      latestState = s;
    });

    const step = (now: number) => {
      if (phaseRef.current !== "loading") return;
      if (startTimeRef.current === null) startTimeRef.current = now;
      const elapsed = now - startTimeRef.current;

      const minDur = minDurationMsRef.current;
      const maxDur = 8000;

      // Real milestones + smooth time creep capped below 90% until genuinely loaded or max 8s
      const realProg = computeRealLoadProgress(latestState);
      const timeCreep = 0.89 * (1 - Math.exp(-elapsed / 1450));
      const allAssetsLoaded =
        isStaticMode ||
        (latestState.fontsReady &&
          latestState.chunkLoaded &&
          latestState.shadersCompiled &&
          latestState.warmFramesRendered &&
          latestState.heroReady);

      let targetProg: number;
      if (elapsed >= maxDur) {
        // Max 8s safety valve: force fallback hero if WebGL hasn't warmed yet and exit cleanly
        if (!allAssetsLoaded && !isStaticMode) {
          updateLoadMilestone({ forceFallbackHero: true });
        }
        targetProg = 1;
      } else if (allAssetsLoaded) {
        const minRatio = Math.min(1, elapsed / Math.max(1, minDur));
        targetProg = minRatio;
      } else {
        targetProg = Math.min(0.9, Math.max(realProg * 0.9, timeCreep));
      }

      // Strictly monotonic visual progress
      const nextVis = Math.max(visualProgRef.current, Math.min(1, targetProg));
      visualProgRef.current = nextVis;

      const pctInt = Math.min(100, Math.round(nextVis * 100));
      if (counterRef.current) {
        counterRef.current.textContent = String(pctInt).padStart(3, "0");
      }
      if (barFillRef.current) {
        barFillRef.current.style.transform = `scaleX(${nextVis})`;
      }
      if (Math.abs(pctInt - lastAriaPct) >= 5 || pctInt === 100) {
        lastAriaPct = pctInt;
        setPercentVal(pctInt);
      }

      // Static slate path (reduced motion / no WebGL / Reduce effects): show pre-inked slate & exit <=200ms
      if (reducedMotionRef.current || isStaticMode) {
        pathRefs.current.forEach((p) => {
          if (p) {
            p.style.opacity = "1";
            p.style.strokeDashoffset = "0";
          }
        });
        finishAndExit();
        return;
      }

      // Animated single-line handwriting + 0-lag pen tip synced in same frame via getPointAtLength()
      let activePenX = 122;
      let activePenY = 174;
      let activeTilt = 24;

      for (let i = 0; i < STROKE_RANGES.length; i++) {
        const range = STROKE_RANGES[i];
        const pathEl = pathRefs.current[i];
        if (!pathEl) continue;

        if (nextVis >= range.end) {
          pathEl.style.opacity = "1";
          pathEl.style.strokeDashoffset = "0";
          const total = pathEl.getTotalLength();
          const endPt = pathEl.getPointAtLength(total);
          activePenX = endPt.x;
          activePenY = endPt.y;
        } else if (nextVis <= range.start) {
          pathEl.style.opacity = "0";
          pathEl.style.strokeDashoffset = "1";
        } else {
          pathEl.style.opacity = "1";
          // Stroke window: first 84% writes stroke cleanly, last 16% lifts pen in a short arc to next stroke start
          const span = range.end - range.start;
          const u = (nextVis - range.start) / Math.max(0.0001, span);
          const nextPathEl = pathRefs.current[i + 1];
          const writeCut = nextPathEl ? 0.84 : 1.0;

          if (u <= writeCut) {
            const drawU = easeInOutSine(u / writeCut);
            pathEl.style.strokeDashoffset = String(1 - drawU);
            const total = pathEl.getTotalLength();
            const pt = pathEl.getPointAtLength(drawU * total);
            const prevPt = pathEl.getPointAtLength(Math.max(0, drawU * total - 1.5));
            const dx = pt.x - prevPt.x;

            // Slight organic hand tremor + velocity tilt
            const tremX = Math.sin(now * 0.026) * 0.45;
            const tremY = Math.cos(now * 0.031) * 0.35;
            activePenX = pt.x + tremX;
            activePenY = pt.y + tremY;
            activeTilt = 24 + Math.max(-5, Math.min(5, dx * 2.2));
          } else {
            // Completed stroke, pen lifting along short arc toward next stroke's start
            pathEl.style.strokeDashoffset = "0";
            const total = pathEl.getTotalLength();
            const fromPt = pathEl.getPointAtLength(total);
            const toPt = nextPathEl ? nextPathEl.getPointAtLength(0) : fromPt;
            const liftU = (u - writeCut) / (1 - writeCut);
            const easedLift = easeInOutSine(liftU);
            const arcLift = Math.sin(liftU * Math.PI) * 14;
            activePenX = fromPt.x + (toPt.x - fromPt.x) * easedLift;
            activePenY = fromPt.y + (toPt.y - fromPt.y) * easedLift - arcLift;
            activeTilt = 24 + Math.sin(liftU * Math.PI) * 9;
          }
        }
      }

      if (penGroupRef.current) {
        penGroupRef.current.setAttribute(
          "transform",
          `translate(${activePenX.toFixed(2)}, ${activePenY.toFixed(2)}) rotate(${activeTilt.toFixed(1)})`
        );
      }

      const minSatisfied = elapsed >= minDur;
      if (nextVis >= 0.999 && minSatisfied && (allAssetsLoaded || elapsed >= maxDur)) {
        finishAndExit();
        return;
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      unsub();
    };
  }, [phase, isStaticMode, finishAndExit]);

  if (phase === "done") return null;

  const isTurning = phase === "turning";

  return (
    <div
      ref={rootRef}
      data-film-loader="true"
      data-loader-phase={phase}
      role="progressbar"
      aria-label="Loading APEX"
      aria-valuetext={`Loading APEX — ${percentVal}%`}
      aria-valuenow={percentVal}
      aria-valuemin={0}
      aria-valuemax={100}
      style={{
        perspective: "1200px",
        transformStyle: "preserve-3d",
        transformOrigin: "left center",
        transition: isStaticMode
          ? "opacity 180ms linear"
          : "transform 380ms cubic-bezier(0.22, 1, 0.36, 1), opacity 340ms ease-out",
        transform: isTurning && !isStaticMode ? "rotateY(-84deg) translateX(-14%)" : "none",
        opacity: isTurning ? 0 : 1,
      }}
      className="film-loader-root fixed inset-0 z-[90] bg-graph-paper text-[#111111] flex flex-col items-center justify-center select-none pointer-events-auto"
    >
      <style
        dangerouslySetInnerHTML={{
          __html: `@media (prefers-reduced-motion:reduce){.film-loader-root{transition:opacity 180ms linear!important;transform:none!important}.film-loader-pen{display:none!important}.film-loader-arm{transform:rotate(0deg)!important}}`,
        }}
      />
      <span className="sr-only">Loading APEX</span>

      {/* 2-frame stepped paper flash overlay */}
      <div
        ref={flashRef}
        aria-hidden="true"
        style={{ opacity: 0 }}
        className="fixed inset-0 z-[95] bg-[#FFFFFF] pointer-events-none"
      />

      {/* Four Corner Crop Marks + Faint Frame Matching HUD Band */}
      <div
        aria-hidden="true"
        style={{
          marginTop: "max(24px, env(safe-area-inset-top))",
          marginRight: "max(24px, env(safe-area-inset-right))",
          marginBottom: "max(24px, env(safe-area-inset-bottom))",
          marginLeft: "max(24px, env(safe-area-inset-left))",
        }}
        className="fixed inset-0 border border-[rgba(17,17,17,0.22)] pointer-events-none"
      >
        <span className="absolute top-0 left-0 w-3.5 h-3.5 border-t-2 border-l-2 border-[#111111]" />
        <span className="absolute top-0 right-0 w-3.5 h-3.5 border-t-2 border-r-2 border-[#111111]" />
        <span className="absolute bottom-0 left-0 w-3.5 h-3.5 border-b-2 border-l-2 border-[#111111]" />
        <span className="absolute bottom-0 right-0 w-3.5 h-3.5 border-b-2 border-r-2 border-[#111111]" />
      </div>

      {/* Centered Hand-Drawn Ink Clapperboard */}
      <div
        ref={slateStageRef}
        className="relative w-[min(90vw,440px)] flex flex-col items-center gap-3 px-2"
      >
        <svg
          viewBox="0 0 420 285"
          aria-hidden="true"
          className="w-full h-auto overflow-visible"
          fill="none"
        >
          {/* Hinged Top Clapper Arm */}
          <g
            ref={armRef}
            className="film-loader-arm"
            style={{
              transformBox: "view-box",
              transformOrigin: "54px 94px",
              transform: isStaticMode ? "rotate(0deg)" : "rotate(-20deg)",
            }}
          >
            <rect
              x="50"
              y="56"
              width="316"
              height="32"
              fill="#F4F1EA"
              stroke="#111111"
              strokeWidth="2"
            />
            <path
              d="M78 56 L94 88 L120 88 L104 56 Z M142 56 L158 88 L184 88 L168 56 Z M206 56 L222 88 L248 88 L232 56 Z M270 56 L286 88 L312 88 L296 56 Z M334 56 L350 88 L366 88 L366 56 Z"
              fill="#111111"
            />
            <circle cx="58" cy="84" r="3" fill="#B91C2E" />
          </g>

          {/* Lower Clapperboard Slate Body + Hard Offset Shadow */}
          <rect x="54" y="96" width="316" height="172" fill="#111111" />
          <rect
            x="50"
            y="92"
            width="316"
            height="172"
            fill="#F4F1EA"
            stroke="#111111"
            strokeWidth="2"
          />
          <rect
            x="50"
            y="92"
            width="316"
            height="26"
            fill="#EAE5DA"
            stroke="#111111"
            strokeWidth="1.5"
          />
          <path
            d="M88 92 L72 118 L98 118 L114 92 Z M152 92 L136 118 L162 118 L178 92 Z M216 92 L200 118 L226 118 L242 92 Z M280 92 L264 118 L290 118 L306 92 Z"
            fill="#111111"
          />

          {/* Ruled Slate Dividers */}
          <line x1="62" y1="184" x2="354" y2="184" stroke="#111111" strokeWidth="1.2" />
          <line x1="146" y1="184" x2="146" y2="254" stroke="#111111" strokeWidth="1.2" />
          <line x1="274" y1="184" x2="274" y2="254" stroke="#111111" strokeWidth="1.2" />

          {/* Printed Slate Field Labels */}
          <text x="66" y="136" fill="#525760" fontSize="10" className="font-mono-label">
            PROD
          </text>
          <text x="66" y="199" fill="#525760" fontSize="10" className="font-mono-label">
            REEL
          </text>
          <text x="158" y="199" fill="#525760" fontSize="10" className="font-mono-label">
            SCENE
          </text>
          <text x="286" y="199" fill="#525760" fontSize="10" className="font-mono-label">
            TAKE
          </text>

          {/* Normalized Single-Line Handwriting Paths (0-lag stroke-dashoffset + getPointAtLength nib) */}
          <g
            stroke="#111111"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            {SLATE_STROKES.map((s, idx) => (
              <path
                key={s.id}
                ref={(el) => {
                  pathRefs.current[idx] = el;
                }}
                d={s.d}
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={isStaticMode ? 0 : 1}
                style={{ opacity: isStaticMode ? 1 : 0 }}
              />
            ))}
          </g>

          {/* 2D SVG Fountain Pen matching the 3D scene pen (#111111 barrel, #B91C2E collar, #33373E nib anchored at (0,0)) */}
          {!isStaticMode && (
            <g ref={penGroupRef} className="film-loader-pen" transform="translate(122, 174) rotate(24)">
              {/* Conical Nib Tip at (0,0) */}
              <polygon points="0,0 5,-16 -5,-16" fill="#33373E" stroke="#111111" strokeWidth="0.9" />
              {/* Crimson Grip Collar */}
              <rect x="-5.5" y="-26" width="11" height="10" fill="#B91C2E" stroke="#111111" strokeWidth="0.9" />
              {/* Matte Ink Barrel */}
              <polygon points="-5.5,-26 5.5,-26 7,-102 -7,-102" fill="#111111" />
            </g>
          )}
        </svg>

        {/* Thin Ink Progress Line Under the Slate + 3-Digit Slashed Tabular Counter */}
        <div className="w-[min(78%,316px)] flex items-center gap-3">
          <div className="relative flex-1 h-[2px] bg-[rgba(17,17,17,0.18)] overflow-hidden">
            <div
              ref={barFillRef}
              style={{ transform: "scaleX(0)" }}
              className="w-full h-full bg-[#111111] origin-left"
            />
          </div>
          <span
            ref={counterRef}
            className="font-mono-label text-[13px] font-medium tabular-slashed text-[#111111] w-[3ch] text-right"
          >
            000
          </span>
        </div>

        {/* Minimal SKIP Hint Appearing After 2s */}
        <div className="h-[22px] flex items-center justify-center">
          {showSkip && phase === "loading" && (
            <span className="font-mono-label text-[11px] font-medium uppercase tracking-[0.14em] text-[#525760]">
              ANY KEY OR CLICK TO SKIP
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
