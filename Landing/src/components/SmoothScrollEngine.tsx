"use client";

import { useEffect } from "react";
import { ReactLenis, useLenis } from "lenis/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { getPerfFlags } from "../lib/perfFlags";
import { publishScrollUpdate, scrollStore } from "../lib/scrollStore";
import { getLoadState, subscribeLoadState } from "../lib/loadCoordinator";

gsap.registerPlugin(ScrollTrigger);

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

function NativeScrollBridge({ runwayId }: { runwayId: string }) {
  useEffect(() => {
    scrollStore.lenis = null;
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

export default function SmoothScrollEngine({
  runwayId = "storyboard-runway",
}: {
  runwayId?: string;
}) {
  if (getPerfFlags().off.lenis) {
    return <NativeScrollBridge runwayId={runwayId} />;
  }

  return (
    <ReactLenis
      root
      options={{
        autoRaf: false,
        duration: 1.15,
        smoothWheel: true,
      }}
    >
      <LenisGsapBridge runwayId={runwayId} />
    </ReactLenis>
  );
}
