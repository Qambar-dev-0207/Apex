"use client";

import dynamic from "next/dynamic";
import { useState, useEffect } from "react";

const AtmosphericParticles = dynamic(() => import("./AtmosphericParticles"), {
  ssr: false,
});

export default function HeroSwarmGate() {
  const [allowSwarm, setAllowSwarm] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;
    const mount = () => setAllowSwarm(true);
    const timer = globalThis.setTimeout(mount, 1500);
    const onChange = () => setAllowSwarm(!mq.matches);
    mq.addEventListener("change", onChange);
    return () => {
      globalThis.clearTimeout(timer);
      mq.removeEventListener("change", onChange);
    };
  }, []);

  if (!allowSwarm) return null;
  return <AtmosphericParticles />;
}
