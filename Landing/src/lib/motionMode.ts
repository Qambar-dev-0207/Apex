"use client";

import { useSyncExternalStore } from "react";

export type LayoutMode = "portrait" | "landscape";

export interface MotionModeState {
  /** Automatic under prefers-reduced-motion: reduce — keeps scroll-driven 3D live with zero time-based motion */
  calmMotion: boolean;
  /** Layout chosen strictly by viewport aspect ratio (< 0.85 => portrait), never User-Agent */
  isPortrait: boolean;
  /** True on coarse pointer / touch devices where Lenis smoothing is disabled */
  isTouch: boolean;
  /** Viewport aspect ratio */
  aspect: number;
  /** Set true ONLY if WebGL is unavailable, crashed, or webglcontextlost fails to restore */
  webglFailed: boolean;
  /** Last tracked viewport width (for width-only refit ignoring URL-bar height shifts) */
  viewportWidth: number;
}

const state: MotionModeState = {
  calmMotion: false,
  isPortrait: false,
  isTouch: false,
  aspect: 16 / 9,
  webglFailed: false,
  viewportWidth: 1440,
};

type Listener = (next: MotionModeState) => void;
const listeners = new Set<Listener>();

const SERVER_SNAPSHOT: MotionModeState = {
  calmMotion: false,
  isPortrait: false,
  isTouch: false,
  aspect: 16 / 9,
  webglFailed: false,
  viewportWidth: 1440,
};

let clientSnapshot: MotionModeState = { ...state };
let activeListenerCount = 0;
let teardownWindowListeners: (() => void) | null = null;

function emit() {
  clientSnapshot = { ...state };
  listeners.forEach((fn) => fn(clientSnapshot));
}

let initialized = false;
let lastWidth = -1;

export function detectWebGLAvailable(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}

export function initMotionModeListeners(): () => void {
  if (typeof window === "undefined") return () => {};

  const updateFromWindow = (force = false) => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqCoarse = window.matchMedia("(pointer: coarse)");

    const nextTouch = mqCoarse.matches || navigator.maxTouchPoints > 0;
    const nextAspect = w / h;
    const nextPortrait = nextAspect < 0.85;
    const nextCalm = mqReduced.matches;

    // On touch portrait devices, height changes come from browser URL-bar show/hide; refit layout only on WIDTH changes
    const widthChanged = w !== lastWidth;
    if (!force && nextTouch && !widthChanged && nextCalm === state.calmMotion) {
      return;
    }

    lastWidth = w;
    state.viewportWidth = w;
    state.aspect = nextAspect;
    state.isPortrait = nextPortrait;
    state.isTouch = nextTouch;
    state.calmMotion = nextCalm;
    emit();
  };

  if (!initialized) {
    initialized = true;
    if (!detectWebGLAvailable()) {
      state.webglFailed = true;
    }
    updateFromWindow(true);
  }

  const onResize = () => updateFromWindow(false);
  const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mqCoarse = window.matchMedia("(pointer: coarse)");
  const onMediaChange = () => updateFromWindow(true);

  window.addEventListener("resize", onResize, { passive: true });
  mqReduced.addEventListener("change", onMediaChange);
  mqCoarse.addEventListener("change", onMediaChange);

  return () => {
    window.removeEventListener("resize", onResize);
    mqReduced.removeEventListener("change", onMediaChange);
    mqCoarse.removeEventListener("change", onMediaChange);
  };
}

export function getMotionMode(): Readonly<MotionModeState> {
  return state;
}

export function reportWebGLFailure(): void {
  if (!state.webglFailed) {
    state.webglFailed = true;
    emit();
  }
}

export function clearWebGLFailure(): void {
  if (state.webglFailed) {
    state.webglFailed = false;
    emit();
  }
}

export function subscribeMotionMode(fn: Listener): () => void {
  if (typeof window !== "undefined" && activeListenerCount === 0) {
    teardownWindowListeners = initMotionModeListeners();
  }
  activeListenerCount += 1;
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    activeListenerCount = Math.max(0, activeListenerCount - 1);
    if (activeListenerCount === 0 && teardownWindowListeners) {
      teardownWindowListeners();
      teardownWindowListeners = null;
    }
  };
}

export function useMotionMode(): MotionModeState {
  return useSyncExternalStore(
    subscribeMotionMode,
    () => clientSnapshot,
    () => SERVER_SNAPSHOT
  );
}
