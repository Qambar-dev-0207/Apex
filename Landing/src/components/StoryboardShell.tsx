"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { publishScrollUpdate } from "../lib/scrollStore";
import StoryboardHUD from "./StoryboardHUD";
import StoryboardShots from "./StoryboardShots";

const CheckpointScene3D = dynamic(() => import("./CheckpointScene3D"), {
  ssr: false,
});

const SmoothScrollEngine = dynamic(() => import("./SmoothScrollEngine"), {
  ssr: false,
});

const PenNibCursor = dynamic(() => import("./PenNibCursor"), {
  ssr: false,
});

function detectAutoStatic(): boolean {
  if (typeof window === "undefined") return false;
  if (window.innerWidth < 768) return true;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;

  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
  };
  if (nav.connection?.saveData) return true;
  if (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 2) {
    return true;
  }
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) {
    return true;
  }

  try {
    const testCanvas = document.createElement("canvas");
    const gl =
      testCanvas.getContext("webgl2") ||
      testCanvas.getContext("webgl") ||
      testCanvas.getContext("experimental-webgl");
    if (!gl) return true;
  } catch {
    return true;
  }

  return false;
}

export default function StoryboardShell({ heroSlot }: { heroSlot: React.ReactNode }) {
  const [manualReduce, setManualReduce] = useState(false);
  const [desktopStatic, setDesktopStatic] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [mounted3D, setMounted3D] = useState(false);
  const [hero3DReady, setHero3DReady] = useState(false);
  const [nativeScrollActive, setNativeScrollActive] = useState(false);

  const isStatic = manualReduce || desktopStatic;
  const hero3DActive = !isStatic && !nativeScrollActive && mounted3D && hero3DReady;

  useEffect(() => {
    const evaluate = () => {
      const mobileViewport = window.innerWidth < 768;
      if (mobileViewport) {
        // Mobile already boots into CSS static fallback from frame 0; avoid forcing a full-tree re-render on mount
        setNativeScrollActive(true);
        setMounted3D(false);
        return;
      }

      const autoFallback = detectAutoStatic();
      setDesktopStatic(autoFallback);
      const shouldStatic = manualReduce || autoFallback;
      setNativeScrollActive(shouldStatic);

      if (!shouldStatic) {
        setMounted3D(true);
        requestAnimationFrame(() => setCanvasReady(true));
      } else {
        setMounted3D(false);
        setHero3DReady(false);
      }
    };

    const rafId = requestAnimationFrame(evaluate);

    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    mqReduced.addEventListener("change", evaluate);
    window.addEventListener("resize", evaluate, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      mqReduced.removeEventListener("change", evaluate);
      window.removeEventListener("resize", evaluate);
    };
  }, [manualReduce]);

  // Native zero-dependency scroll progress tracker whenever Static Fallback / mobile is active
  useEffect(() => {
    if (!nativeScrollActive) return;

    const onScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / max));
      let idx = 0;
      for (let i = 0; i < 8; i++) {
        const el = document.getElementById(`shot-0${i + 1}`);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.45) {
          idx = i;
        }
      }
      publishScrollUpdate(progress, 0, idx);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [nativeScrollActive]);

  const handleToggleReduceEffects = useCallback(() => {
    setManualReduce((prev) => !prev);
  }, []);

  return (
    <div className="relative min-h-screen w-full text-[#111111]">
      <a
        href="#install-command"
        className="sr-only focus:not-sr-only focus:fixed focus:top-16 focus:left-4 z-[60] inline-flex items-center min-h-[44px] px-4 ink-btn-primary font-mono-label text-[12px]"
      >
        Skip to install command
      </a>

      {/* Lightweight Pen-Drawn Loader visible briefly between first paint & deferred WebGL chunk */}
      {!isStatic && !nativeScrollActive && !canvasReady && (
        <div
          aria-hidden="true"
          className="fixed bottom-16 right-6 z-20 pointer-events-none flex items-center gap-2 paper-veil px-2.5 py-1"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path
              d="M3 21 L10 14 L20 4 L17 1 L7 11 Z"
              stroke="#111111"
              strokeWidth="1.5"
              className="pen-loader-stroke"
            />
          </svg>
          <span className="font-mono-label text-[10px] uppercase text-[#525760]">
            3D DESK
          </span>
        </div>
      )}

      {/* Lazy-Mounted WebGL Desk Scene & Lenis/GSAP Scroll Coordinator (desktop capable only) */}
      {mounted3D && !isStatic && (
        <>
          <SmoothScrollEngine runwayId="storyboard-runway" />
          <CheckpointScene3D onHeroReady={() => setHero3DReady(true)} />
          <PenNibCursor />
        </>
      )}

      {/* Persistent Minimal Storyboard HUD */}
      <StoryboardHUD
        reduceEffects={isStatic}
        onToggleReduceEffects={handleToggleReduceEffects}
      />

      {/* Master Storyboard Runway (960vh desktop 3D / vertical static panels on fallback) */}
      <main
        id="storyboard-runway"
        data-static-mode={isStatic ? "true" : "false"}
        className="relative w-full pointer-events-none"
      >
        <StoryboardShots isStatic={isStatic} hero3DActive={hero3DActive} heroSlot={heroSlot} />
      </main>
    </div>
  );
}
