"use client";

import React, { Component, useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { subscribeLoadState, updateLoadMilestone } from "../lib/loadCoordinator";
import { reportWebGLFailure, useMotionMode } from "../lib/motionMode";
import { PerfFlags, getPerfFlags } from "../lib/perfFlags";
import FilmSlateLoader from "./FilmSlateLoader";
import PerfOverlay from "./PerfOverlay";
import StoryboardHUD from "./StoryboardHUD";
import StoryboardShots from "./StoryboardShots";
import WebGLFailurePage from "./WebGLFailurePage";

const CheckpointScene3D = dynamic(() => import("./CheckpointScene3D"), {
  ssr: false,
});

const SmoothScrollEngine = dynamic(() => import("./SmoothScrollEngine"), {
  ssr: false,
});

const PenNibCursor = dynamic(() => import("./PenNibCursor"), {
  ssr: false,
});

class SceneErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    reportWebGLFailure();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

const emptySubscribe = () => () => {};
const SERVER_PERF_FLAGS: PerfFlags = {
  perfOverlay: false,
  tierOverride: null,
  off: {
    postfx: false,
    dof: false,
    dust: false,
    grain: false,
    afterimage: false,
    html: false,
    ink: false,
    shadows: false,
    sketch: false,
    hud: false,
    lenis: false,
    pen: false,
  },
  offList: [],
};

export default function StoryboardShell({ heroSlot }: { heroSlot: React.ReactNode }) {
  const { isPortrait, isTouch, webglFailed } = useMotionMode();
  const [hero3DReady, setHero3DReady] = useState(false);
  const [forceFallbackHero, setForceFallbackHero] = useState(false);
  const perfFlags = useSyncExternalStore(
    emptySubscribe,
    () => getPerfFlags(),
    () => SERVER_PERF_FLAGS
  );

  const showFailurePage = webglFailed || forceFallbackHero;
  const hero3DActive = !showFailurePage && hero3DReady;

  useEffect(() => {
    return subscribeLoadState((s) => {
      if (s.forceFallbackHero) setForceFallbackHero(true);
    });
  }, []);

  if (showFailurePage) {
    return <WebGLFailurePage />;
  }

  return (
    <div className="relative min-h-[100svh] w-full text-[#111111]">
      <a
        href="#install-command"
        className="sr-only focus:not-sr-only focus:fixed focus:top-16 focus:left-4 z-[60] inline-flex items-center min-h-[44px] px-4 ink-btn-primary font-mono-label text-[12px]"
      >
        Skip to install command
      </a>

      {/* Film Slate Preloader Overlay */}
      <FilmSlateLoader />

      {/* Always-On Live 3D WebGL Desk & Scroll Engine (all viewports >= 320px) */}
      <SceneErrorBoundary>
        <SmoothScrollEngine runwayId="storyboard-runway" />
        <CheckpointScene3D
          onHeroReady={() => {
            setHero3DReady(true);
            updateLoadMilestone({ heroReady: true });
          }}
        />
        {!isPortrait && !isTouch && !perfFlags.off.pen && <PenNibCursor />}
      </SceneErrorBoundary>

      {/* Persistent Minimal Storyboard HUD */}
      {!perfFlags.off.hud && <StoryboardHUD />}

      {/* ?perf=1 Live Performance & GPU Telemetry Overlay */}
      <PerfOverlay />

      {/* Master Storyboard Runway (960svh landscape / 520svh portrait) */}
      <main
        id="storyboard-runway"
        className="relative w-full pointer-events-none"
      >
        <StoryboardShots hero3DActive={hero3DActive} heroSlot={heroSlot} />
      </main>
    </div>
  );
}
