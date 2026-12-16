import type Lenis from "lenis";
import { getMotionMode } from "./motionMode";
import { SHOTS, clamp01 } from "./shots";

export type ProgressSubscriber = (
  progress: number,
  velocity: number,
  activeIndex: number
) => void;

export interface ScrollRuntimeState {
  progress: number;
  velocity: number;
  activeIndex: number;
  isHighVelocity: boolean;
  debugOverride: number | null;
  lenis: Lenis | null;
}

export const scrollStore: ScrollRuntimeState = {
  progress: 0,
  velocity: 0,
  activeIndex: 0,
  isHighVelocity: false,
  debugOverride: null,
  lenis: null,
};

const subscribers = new Set<ProgressSubscriber>();

export function subscribeScroll(fn: ProgressSubscriber): () => void {
  subscribers.add(fn);
  fn(getEffectiveProgress(), scrollStore.velocity, scrollStore.activeIndex);
  return () => {
    subscribers.delete(fn);
  };
}

export function getEffectiveProgress(): number {
  if (scrollStore.debugOverride !== null) {
    return clamp01(scrollStore.debugOverride);
  }
  return clamp01(scrollStore.progress);
}

export function computeShotIndex(progress: number): number {
  const p = clamp01(progress);
  for (let i = 0; i < SHOTS.length; i++) {
    if (p < SHOTS[i].end || i === SHOTS.length - 1) {
      return i;
    }
  }
  return SHOTS.length - 1;
}

export function publishScrollUpdate(
  progress: number,
  velocity: number,
  explicitIndex?: number
): void {
  scrollStore.progress = clamp01(progress);
  scrollStore.velocity = velocity;
  scrollStore.isHighVelocity = Math.abs(velocity) > 1900;

  const effective = getEffectiveProgress();
  const idx = explicitIndex !== undefined ? explicitIndex : computeShotIndex(effective);
  scrollStore.activeIndex = idx;

  subscribers.forEach((fn) => fn(effective, velocity, idx));
}

export function setDebugProgress(value: number | null): void {
  scrollStore.debugOverride = value === null ? null : clamp01(value);
  const effective = getEffectiveProgress();
  const idx = computeShotIndex(effective);
  scrollStore.activeIndex = idx;
  subscribers.forEach((fn) => fn(effective, 0, idx));
}

export function scrollToShot(shotIndex: number): void {
  const targetShot = SHOTS[Math.max(0, Math.min(SHOTS.length - 1, shotIndex))];
  if (!targetShot) return;

  if (getMotionMode().isPortrait) {
    const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const targetFrac =
      shotIndex === 0
        ? 0
        : shotIndex === SHOTS.length - 1
          ? 1
          : targetShot.mobileStart + (targetShot.mobileEnd - targetShot.mobileStart) * 0.35;
    window.scrollTo({ top: Math.round(targetFrac * maxY), behavior: "auto" });
    return;
  }

  if (shotIndex === 0) {
    if (scrollStore.lenis) {
      scrollStore.lenis.scrollTo(0, { duration: 0.9 });
    } else {
      window.scrollTo({ top: 0 });
    }
    return;
  }

  const el = document.getElementById(targetShot.id);

  if (scrollStore.lenis && el) {
    const targetY = el.offsetTop + 48;
    scrollStore.lenis.scrollTo(targetY, { duration: 0.75 });
    return;
  }

  if (el) {
    window.scrollTo({ top: el.offsetTop + 12, behavior: "auto" });
  }
}
