/**
 * Canonical notebook page template, ruled-line snapping pitch, seeded PRNG,
 * and tileable anisotropic paper-fibre noise LUT for deterministic ink bleed.
 */

export const PAGE_W = 1024;
export const PAGE_H = 688;

/** First horizontal ruled baseline & vertical pitch derived from page template. */
export const RULE_FIRST_Y = 148;
export const RULE_PITCH = 56;
export const MARGIN_X = 96;

/** Snaps a row index (can be fractional like 0.0 or 1.0) onto exact ruled baselines. */
export function ruleBaselineY(rowIndex: number): number {
  return RULE_FIRST_Y + rowIndex * RULE_PITCH;
}

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seedInput: string | number): () => number {
  let a = typeof seedInput === "number" ? seedInput >>> 0 : hashSeed(seedInput);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 2D value noise helper on a periodic grid (period px). */
function periodicNoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const hash2 = (ix: number, iy: number) => {
    const wx = ((ix % period) + period) % period;
    const wy = ((iy % period) + period) % period;
    let n = (wx * 374761393 + wy * 668265263 + seed * 1442695041) | 0;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };

  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);

  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

export const LUT_SIZE = 256;

/**
 * Precomputed tileable anisotropic horizontal paper-fibre LUT (256x256 floats in [0..1]).
 * Stretched 3.5x horizontally so fibres run roughly horizontal along paper tooth.
 */
let cachedFibreLut: Float32Array | null = null;
export function getPaperFibreLut(): Float32Array {
  if (cachedFibreLut) return cachedFibreLut;
  const lut = new Float32Array(LUT_SIZE * LUT_SIZE);
  for (let y = 0; y < LUT_SIZE; y++) {
    for (let x = 0; x < LUT_SIZE; x++) {
      // Horizontal anisotropic frequencies (low X freq = long horizontal paper fibres)
      const f1 = periodicNoise(x * 0.08, y * 0.36, 32, 17);
      const f2 = periodicNoise(x * 0.16, y * 0.72, 64, 53);
      const grain = periodicNoise(x * 0.5, y * 0.5, 128, 97);
      lut[y * LUT_SIZE + x] = f1 * 0.52 + f2 * 0.32 + grain * 0.16;
    }
  }
  cachedFibreLut = lut;
  return lut;
}

/** Exact check whether a stain bbox (+pad around each textRect) intersects any protected text/QR rect. */
export function rectsOverlap(a: RectBox, b: RectBox, pad = 0): boolean {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w > b.x - pad &&
    a.y < b.y + b.h + pad &&
    a.y + a.h > b.y - pad
  );
}
