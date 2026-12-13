export interface LoadProgressState {
  fontsReady: boolean;
  troikaWoffReady: boolean;
  chunkLoaded: boolean;
  shadersCompiled: boolean;
  warmFramesRendered: boolean;
  heroReady: boolean;
  loaderFinished: boolean;
  introUnlocked: boolean;
  forceFallbackHero: boolean;
}

type Listener = (state: LoadProgressState) => void;

const INITIAL_STATE: LoadProgressState = {
  fontsReady: false,
  troikaWoffReady: false,
  chunkLoaded: false,
  shadersCompiled: false,
  warmFramesRendered: false,
  heroReady: false,
  loaderFinished: false,
  introUnlocked: false,
  forceFallbackHero: false,
};

let currentState: LoadProgressState = { ...INITIAL_STATE };
const listeners = new Set<Listener>();
let preloadStarted = false;

function emit() {
  listeners.forEach((fn) => fn(currentState));
}

export function getLoadState(): LoadProgressState {
  return currentState;
}

export function subscribeLoadState(fn: Listener): () => void {
  listeners.add(fn);
  fn(currentState);
  return () => {
    listeners.delete(fn);
  };
}

export function updateLoadMilestone(patch: Partial<LoadProgressState>): void {
  let changed = false;
  for (const k of Object.keys(patch) as (keyof LoadProgressState)[]) {
    if (patch[k] !== undefined && currentState[k] !== patch[k]) {
      currentState = { ...currentState, [k]: patch[k] };
      changed = true;
    }
  }
  if (changed) emit();
}

/** Computes real weighted milestone progress in [0..1]. */
export function computeRealLoadProgress(s: LoadProgressState): number {
  let p = 0;
  if (s.fontsReady) p += 0.1;
  if (s.troikaWoffReady) p += 0.12;
  if (s.chunkLoaded) p += 0.24;
  if (s.shadersCompiled) p += 0.28;
  if (s.warmFramesRendered) p += 0.14;
  if (s.heroReady) p += 0.12;
  return Math.min(1, p);
}

/** Preloads document fonts and the 3 Troika WOFF font binaries used in Shot 01. */
export function startFontAndAssetPreload(): void {
  if (typeof window === "undefined" || preloadStarted) return;
  preloadStarted = true;

  if (document.fonts?.ready) {
    document.fonts.ready
      .then(() => updateLoadMilestone({ fontsReady: true }))
      .catch(() => updateLoadMilestone({ fontsReady: true }));
  } else {
    updateLoadMilestone({ fontsReady: true });
  }

  const woffs = [
    "/fonts/instrument-serif-regular.woff",
    "/fonts/instrument-serif-italic.woff",
    "/fonts/ibm-plex-mono-regular.woff",
  ];

  Promise.all(
    woffs.map((url) =>
      fetch(url, { cache: "force-cache" }).catch(() => null)
    )
  ).finally(() => {
    updateLoadMilestone({ troikaWoffReady: true });
  });
}
