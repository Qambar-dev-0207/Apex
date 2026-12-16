"use client";

import { useEffect } from "react";
import { ReactLenis, useLenis } from "lenis/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useMotionMode } from "../lib/motionMode";
import { getPerfFlags } from "../lib/perfFlags";
import { computeShotIndex, publishScrollUpdate, scrollStore } from "../lib/scrollStore";
import { getLoadState, subscribeLoadState } from "../lib/loadCoordinator";
import { SHOTS, clamp01, mapPortraitFractionToCanonical } from "../lib/shots";

gsap.registerPlugin(ScrollTrigger);

function computePortraitMappedProgress(): { progress: number; activeIndex: number } {
  const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const rawFraction = clamp01(window.scrollY / maxY);
  const canonical = mapPortraitFractionToCanonical(rawFraction);
  return { progress: canonical, activeIndex: computeShotIndex(canonical) };
}

function LenisGsapBridge({ runwayId }: { runwayId: string }) {
  const lenis = useLenis();

  useEffect(() => {
    if (!lenis) return;

    scrollStore.lenis = lenis;
    if (!getLoadState().loaderFinished) {
      lenis.stop();
    }
    const unsubLoad = subscribeLoadState((s) => {
      if (!s.loaderFinished) {
        lenis.stop();
      } else {
        lenis.start();
        ScrollTrigger.refresh();
      }
    });

    lenis.on("scroll", ScrollTrigger.update);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      unsubLoad();
      gsap.ticker.remove(tick);
      lenis.off("scroll", ScrollTrigger.update);
      if (scrollStore.lenis === lenis) {
        scrollStore.lenis = null;
      }
    };
  }, [lenis]);

  useEffect(() => {
    const el = document.getElementById(runwayId);
    if (!el) return;

    const trigger = ScrollTrigger.create({
      trigger: el,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => {
        publishScrollUpdate(self.progress, self.getVelocity());
      },
    });

    ScrollTrigger.refresh();
    return () => {
      trigger.kill();
    };
  }, [runwayId]);

  return null;
}

/**
 * Native scroll listener for touch devices and ?off=lenis:
 * passive scroll listener + single coalesced rAF, width-only resize refit.
 */
function NativeTouchScrollBridge({ isPortrait }: { isPortrait: boolean }) {
  useEffect(() => {
    scrollStore.lenis = null;

    let rafId: number | null = null;
    let prevScrollY = window.scrollY;
    let prevT = performance.now();
    let prevWidth = window.innerWidth;

    const measure = () => {
      rafId = null;
      const now = performance.now();
      const dt = Math.max(0.008, (now - prevT) / 1000);
      const curY = window.scrollY;
      const vel = (curY - prevScrollY) / dt;
      prevScrollY = curY;
      prevT = now;

      if (isPortrait) {
        const mapped = computePortraitMappedProgress();
        publishScrollUpdate(mapped.progress, vel, mapped.activeIndex);
      } else {
        const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const p = clamp01(curY / maxY);
        publishScrollUpdate(p, vel, computeShotIndex(p));
      }
    };

    const scheduleMeasure = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(measure);
    };

    const onResize = () => {
      // Ignore mobile URL-bar height changes; refit ONLY when viewport width changes
      if (window.innerWidth !== prevWidth) {
        prevWidth = window.innerWidth;
        scheduleMeasure();
      }
    };

    measure();
    window.addEventListener("scroll", scheduleMeasure, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleMeasure);
      window.removeEventListener("resize", onResize);
    };
  }, [isPortrait]);

  return null;
}

export default function SmoothScrollEngine({ runwayId }: { runwayId: string }) {
  const { isTouch, isPortrait, calmMotion } = useMotionMode();
  const disableLenis = isTouch || isPortrait || calmMotion || getPerfFlags().off.lenis;

  if (disableLenis) {
    return <NativeTouchScrollBridge isPortrait={isPortrait} />;
  }

  return (
    <ReactLenis
      root
      options={{
        lerp: 0.22,
        smoothWheel: true,
        syncTouch: false,
        wheelMultiplier: 1.0,
      }}
    >
      <LenisGsapBridge runwayId={runwayId} />
    </ReactLenis>
  );
}
