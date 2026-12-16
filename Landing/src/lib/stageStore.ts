import { getMotionMode } from "./motionMode";

export interface StageBoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface StageOverlapSample {
  shotIndex: number;
  subjectBox: StageBoxRect;
  cardBoxes: StageBoxRect[];
  overlaps: boolean;
}

const stageElements = new Map<number, HTMLElement>();
const stageRects = new Map<number, StageBoxRect>();

let sharedResizeObserver: ResizeObserver | null = null;
let lastObservedViewport = { w: 0, h: 0 };

function updateSingleRect(index: number, el: HTMLElement) {
  const r = el.getBoundingClientRect();
  if (r.width > 0 && r.height > 0) {
    stageRects.set(index, {
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
    });
  }
}

export function refreshAllStageRects(): void {
  stageElements.forEach((el, idx) => updateSingleRect(idx, el));
}

export function registerStageElement(index: number, el: HTMLElement | null): void {
  if (typeof window === "undefined") return;

  if (!el) {
    const prev = stageElements.get(index);
    if (prev && sharedResizeObserver) {
      sharedResizeObserver.unobserve(prev);
    }
    stageElements.delete(index);
    return;
  }

  stageElements.set(index, el);
  updateSingleRect(index, el);

  if (!sharedResizeObserver && typeof ResizeObserver !== "undefined") {
    sharedResizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const target = entry.target as HTMLElement;
        const idxAttr = Number(target.dataset.stageShot ?? "-1");
        if (idxAttr >= 0) {
          updateSingleRect(idxAttr, target);
        }
      }
    });
  }
  sharedResizeObserver?.observe(el);
}

/**
 * Returns a layout-relative target stage rect for a given shot index inside the active viewport.
 * Because tall sticky shots stay pinned while others scroll, refresh rect synchronously when needed.
 */
export function getStageRect(shotIndex: number): StageBoxRect {
  if (typeof window !== "undefined") {
    const mode = getMotionMode();
    // On portrait touch viewports, reserve top ~56svh stage band and ignore URL-bar height jitter
    if (mode.isPortrait) {
      if (lastObservedViewport.w !== window.innerWidth) {
        lastObservedViewport = { w: window.innerWidth, h: window.innerHeight };
      }
      const w = lastObservedViewport.w || window.innerWidth;
      const h = lastObservedViewport.h || window.innerHeight;
      const topPad = 68;
      const usableH = Math.max(180, Math.round(h * 0.56) - topPad);
      return {
        left: 16,
        top: topPad,
        width: Math.max(240, w - 32),
        height: usableH,
      };
    }

    if (
      lastObservedViewport.w !== window.innerWidth ||
      (!mode.isTouch && lastObservedViewport.h !== window.innerHeight)
    ) {
      lastObservedViewport = { w: window.innerWidth, h: window.innerHeight };
      refreshAllStageRects();
    }
  }

  const el = stageElements.get(shotIndex);
  if (el) {
    const r = el.getBoundingClientRect();
    // Only trust live rect if the shot container is overlapping the viewport vertically
    if (r.width > 10 && r.height > 10 && r.bottom > 0 && r.top < window.innerHeight) {
      const clampedTop = Math.max(58, r.top);
      const clampedBottom = Math.min(window.innerHeight - 36, r.bottom);
      const usableH = Math.max(80, clampedBottom - clampedTop);
      const rect = {
        left: r.left,
        top: clampedTop,
        width: r.width,
        height: usableH,
      };
      stageRects.set(shotIndex, rect);
      return rect;
    }
  }

  const cached = stageRects.get(shotIndex);
  if (cached && cached.width > 10 && cached.height > 10) {
    return cached;
  }

  // Fallback safe rect matching CSS grid proportions
  const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
  const vh = typeof window !== "undefined" ? window.innerHeight : 900;
  if (vw < 1024) {
    return { left: 24, top: 72, width: vw - 48, height: Math.max(180, vh * 0.42) };
  }
  return { left: vw * 0.46, top: 88, width: vw * 0.48, height: vh - 160 };
}

export const debugStageState: {
  latest: StageOverlapSample | null;
} = {
  latest: null,
};
