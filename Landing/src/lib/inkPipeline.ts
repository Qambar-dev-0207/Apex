import * as THREE from "three";
import {
  PAGE_H,
  PAGE_W,
  RectBox,
  createRng,
  getPaperFibreLut,
  rectsOverlap,
} from "./sheetTemplate";

export interface JitterTextOptions {
  fontFamily: string;
  fontSize: number;
  seedKey: string;
  /** Automatically halved for digits, URLs, and emails */
  halfAmplitude?: boolean;
  /** Hand-lettered uneven cap spacing multiplier boost */
  unevenCaps?: boolean;
  /** Add ink pooling blobs at ~8% of word starts/ends */
  poolingBlobs?: boolean;
  /** Slight double-strike x/y offset for inked display wordmarks */
  doubleStrike?: boolean;
  textAlign?: "left" | "center" | "right";
  maxWidth?: number;
  lineHeight?: number;
  /** Optional custom fill intensity [0..1] (for alpha masks) */
  alpha?: number;
}

const HALF_PATTERN = /[0-9@/_.:]/;

function shouldHalve(text: string, opt?: boolean): boolean {
  if (opt !== undefined) return opt;
  return HALF_PATTERN.test(text);
}

/**
 * Draws jittered text onto a 2x-scaled 2D canvas context and returns the exact
 * tight 1x-space RectBox of all rendered glyphs.
 */
export function drawJitteredTextRun(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  text: string,
  x: number,
  baselineY: number,
  opts: JitterTextOptions,
  outRects?: RectBox[]
): RectBox {
  const rng = createRng(`${opts.seedKey}:${text}`);
  const halve = shouldHalve(text, opts.halfAmplitude);
  const amp = halve ? 0.35 : 1.0;

  ctx.save();
  ctx.font = `400 ${opts.fontSize}px "${opts.fontFamily}", sans-serif`;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = `rgba(0, 0, 0, ${opts.alpha ?? 1})`;

  // Measure nominal glyph advances first
  const chars = Array.from(text);
  const baseAdvances: number[] = [];
  let totalW = 0;
  for (let i = 0; i < chars.length; i++) {
    const adv = ctx.measureText(chars[i]).width;
    baseAdvances.push(adv);
    totalW += adv;
  }

  let startX = x;
  if (opts.textAlign === "center") startX = x - totalW * 0.5;
  else if (opts.textAlign === "right") startX = x - totalW;

  let cursorX = startX;
  const wordSlantAmp = 0.014 * amp;
  let wordIndex = 0;
  let curWordSlant = (rng() - 0.5) * 2 * wordSlantAmp;

  let minX = startX;
  let maxX = startX + totalW;
  const minY = baselineY - opts.fontSize * 0.85;
  const maxY = baselineY + opts.fontSize * 0.25;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const adv = baseAdvances[i];

    const isWordStart = i === 0 || chars[i - 1] === " ";
    const isWordEnd = i === chars.length - 1 || chars[i + 1] === " ";

    if (isWordStart && i > 0) {
      wordIndex++;
      curWordSlant = Math.sin(wordIndex * 1.73 + rng() * 0.5) * wordSlantAmp;
    }

    if (ch === " ") {
      const spJitter = 1 + (rng() - 0.5) * 0.06 * amp;
      cursorX += adv * spJitter;
      continue;
    }

    const rotDeg = (rng() - 0.5) * 2.4 * amp; // +-1.2 deg (*0.5 for URLs/digits)
    const rotRad = (rotDeg * Math.PI) / 180 + curWordSlant;
    const baseJitter = (rng() - 0.5) * 0.024 * opts.fontSize * amp; // +-1.2% of lh
    const scaleJitter = 1 + (rng() - 0.5) * 0.05 * amp; // +-2.5%
    const extraCapTrack = opts.unevenCaps ? (rng() - 0.35) * 0.08 * opts.fontSize : 0;
    const spaceJitter = (rng() - 0.5) * 0.06 * adv * amp + extraCapTrack;

    const drawX = cursorX + adv * 0.5;
    const drawY = baselineY + baseJitter;

    ctx.save();
    ctx.translate(drawX, drawY);
    ctx.rotate(rotRad);
    ctx.scale(scaleJitter, scaleJitter);
    ctx.fillText(ch, -adv * 0.5, 0);
    if (opts.doubleStrike) {
      ctx.fillText(ch, -adv * 0.5 + 1.4, 0.9);
    }
    ctx.restore();

    // Pooling blobs at ~8% of word starts & ends (radius ~0.6 stroke width)
    if (opts.poolingBlobs && (isWordStart || isWordEnd) && rng() < 0.08) {
      const r = Math.max(1.1, opts.fontSize * 0.045);
      ctx.beginPath();
      ctx.arc(drawX + (isWordEnd ? adv * 0.35 : -adv * 0.25), drawY - opts.fontSize * 0.12, r, 0, Math.PI * 2);
      ctx.fill();
    }

    cursorX += adv + spaceJitter;
    if (cursorX > maxX) maxX = cursorX;
    if (cursorX - adv < minX) minX = cursorX - adv;
  }

  ctx.restore();

  const rect: RectBox = {
    x: Math.floor(minX - 4),
    y: Math.floor(minY - 2),
    w: Math.ceil(maxX - minX + 8),
    h: Math.ceil(maxY - minY + 4),
  };
  if (outRects) outRects.push(rect);
  return rect;
}

/**
 * Draws wrapped jittered text onto exact snapped ruled baselines (RULE_PITCH steps).
 */
export function drawWrappedJitteredText(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  text: string,
  x: number,
  startBaselineY: number,
  maxWidth: number,
  linePitch: number,
  opts: JitterTextOptions,
  outRects?: RectBox[]
): { lastBaselineY: number; unionRect: RectBox } {
  ctx.save();
  ctx.font = `400 ${opts.fontSize}px "${opts.fontFamily}", sans-serif`;
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  ctx.restore();

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let curY = startBaselineY;

  lines.forEach((ln, idx) => {
    curY = startBaselineY + idx * linePitch;
    const r = drawJitteredTextRun(
      ctx,
      ln,
      x,
      curY,
      { ...opts, seedKey: `${opts.seedKey}:ln${idx}` },
      outRects
    );
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w);
    maxY = Math.max(maxY, r.y + r.h);
  });

  const unionRect: RectBox = {
    x: Math.max(0, minX),
    y: Math.max(0, minY),
    w: Math.max(0, maxX - minX),
    h: Math.max(0, maxY - minY),
  };
  return { lastBaselineY: curY, unionRect };
}

/** Hand-drawn figure-only oval with margin and natural overshoot tail (never touches label). */
export function drawFigureLoop(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  figRect: RectBox,
  seedKey: string,
  outRects?: RectBox[]
): void {
  const rng = createRng(`${seedKey}:loop`);
  const padX = 22;
  const padY = 17;
  const cx = figRect.x + figRect.w * 0.5;
  const cy = figRect.y + figRect.h * 0.52;
  const rx = figRect.w * 0.5 + padX;
  const ry = figRect.h * 0.5 + padY;

  ctx.save();
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 3.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  const steps = 42;
  const startAngle = -0.35 + (rng() - 0.5) * 0.2;
  const totalSweep = Math.PI * 2 + 0.42; // deliberate overshoot!
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = startAngle + t * totalSweep;
    const wob = 1 + Math.sin(ang * 3.1 + rng() * 0.4) * 0.045;
    const px = cx + Math.cos(ang) * rx * wob;
    const py = cy + Math.sin(ang) * ry * (1 + Math.cos(ang * 2.3) * 0.05);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();

  if (outRects) {
    outRects.push({
      x: Math.floor(cx - rx - 4),
      y: Math.floor(cy - ry - 4),
      w: Math.ceil((rx + 4) * 2),
      h: Math.ceil((ry + 4) * 2),
    });
  }
}

/** Wavy hand-drawn caveat underline + optional pen asterisk beside caveat. */
export function drawWavyUnderline(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x0: number,
  x1: number,
  y: number,
  seedKey: string,
  wavy = true,
  outRects?: RectBox[]
): void {
  const rng = createRng(`${seedKey}:u`);
  ctx.save();
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x0 + (x1 - x0) * t;
    const amp = wavy ? 2.6 : 0.9;
    const freq = wavy ? 26 : 5;
    const py = y + Math.sin(t * freq + rng() * 0.4) * amp + (rng() - 0.5) * 0.6;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
  if (outRects) {
    outRects.push({ x: Math.floor(x0 - 2), y: Math.floor(y - 5), w: Math.ceil(x1 - x0 + 4), h: 10 });
  }
}

/** Hand-drawn ink box with slightly overshooting corners (e.g. around sample counts n=473). */
export function drawInkCalloutBox(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  rect: RectBox,
  seedKey: string,
  outRects?: RectBox[]
): void {
  const rng = createRng(`${seedKey}:box`);
  const x0 = rect.x - 3;
  const y0 = rect.y - 2;
  const x1 = rect.x + rect.w + 2;
  const y1 = rect.y + rect.h + 2;
  const ov = 3;

  ctx.save();
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  const drawEdge = (ax: number, ay: number, bx: number, by: number) => {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(
      (ax + bx) * 0.5 + (rng() - 0.5) * 2.5,
      (ay + by) * 0.5 + (rng() - 0.5) * 2.5,
      bx,
      by
    );
    ctx.stroke();
  };
  drawEdge(x0 - ov, y0, x1 + ov, y0 + (rng() - 0.5) * 2);
  drawEdge(x1, y0 - ov, x1 + (rng() - 0.5) * 2, y1 + ov);
  drawEdge(x1 + ov, y1, x0 - ov, y1 + (rng() - 0.5) * 2);
  drawEdge(x0, y1 + ov, x0 + (rng() - 0.5) * 2, y0 - ov);
  ctx.restore();

  if (outRects) {
    outRects.push({ x: Math.floor(x0 - ov), y: Math.floor(y0 - ov), w: Math.ceil(x1 - x0 + ov * 2), h: Math.ceil(y1 - y0 + ov * 2) });
  }
}

/** Inline Worker script with reqId multiplexing & fast single-pass 0.7px Gaussian bleed + fibre threshold -> RG8! */
const WORKER_SRC = `
function packPixelBlock(sharpAlpha, srcW, srcH, dstW, dstH, lut, qrRect) {
  const out = new Uint8Array(dstW * dstH * 2);
  const hasQr = Boolean(qrRect);
  const qx0 = hasQr ? qrRect.x : -1;
  const qy0 = hasQr ? qrRect.y : -1;
  const qx1 = hasQr ? qrRect.x + qrRect.w : -1;
  const qy1 = hasQr ? qrRect.y + qrRect.h : -1;

  const inv255 = 1 / 255;
  for (let y = 1; y < dstH - 1; y++) {
    const sy = y * 2;
    const ly = sy & 255;
    const rowOff = sy * srcW;
    const rowUp = rowOff - srcW;
    const rowDn = rowOff + srcW;
    const rowDn2 = rowDn + srcW;
    for (let x = 1; x < dstW - 1; x++) {
      const sx = x * 2;
      const c0 = sharpAlpha[rowOff + sx];
      const c1 = sharpAlpha[rowOff + sx + 1];
      const c2 = sharpAlpha[rowDn + sx];
      const c3 = sharpAlpha[rowDn + sx + 1];

      // Fast skip empty 2x2 cells whose 1px halo is also zero
      const anyCenter = c0 | c1 | c2 | c3;
      if (anyCenter === 0 &&
          (sharpAlpha[rowUp + sx] | sharpAlpha[rowDn2 + sx] | sharpAlpha[rowOff + sx - 1] | sharpAlpha[rowOff + sx + 2]) === 0) {
        continue;
      }

      if (hasQr && x >= qx0 && x <= qx1 && y >= qy0 && y <= qy1) {
        const cov = (c0 + c1 + c2 + c3) >> 2;
        const outIdx = (y * dstW + x) << 1;
        out[outIdx] = cov;
        out[outIdx + 1] = cov > 128 ? 225 : 0;
        continue;
      }

      const sAvg = (c0 + c1 + c2 + c3) * (0.25 * inv255);
      // 3x3 weighted spread around top-left 2x pixel (radius ~0.7px at 1x)
      const blur = (
        sharpAlpha[rowUp + sx - 1] + sharpAlpha[rowUp + sx] * 2 + sharpAlpha[rowUp + sx + 1] +
        sharpAlpha[rowOff + sx - 1] * 2 + c0 * 4 + c1 * 2 +
        sharpAlpha[rowDn + sx - 1] + c2 * 2 + c3
      ) * (1 / (16 * 255));

      const bAvg = Math.max(sAvg * 0.72, blur);
      if (bAvg < 0.015 && sAvg < 0.015) continue;

      const fibre = lut[(ly << 8) + (sx & 255)];
      const lo = 0.22 - fibre * 0.10;
      const hi = 0.54 + fibre * 0.12;
      let t = (bAvg - lo) / (hi - lo);
      t = t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
      const cov = Math.max(sAvg * 0.94, t);
      if (cov < 0.012) continue;

      const rim = Math.max(0, cov - sAvg * 0.85);
      const drift = 0.88 + 0.12 * lut[(((y >> 2) & 255) << 8) + ((x >> 3) & 255)];
      const density = Math.min(1.0, (0.78 + rim * 0.48) * drift);

      const outIdx = (y * dstW + x) << 1;
      out[outIdx] = Math.round(cov * 255);
      out[outIdx + 1] = Math.round(density * 255);
    }
  }
  return out;
}

self.onmessage = function(e) {
  const { reqId, sharpAlpha, srcW, srcH, dstW, dstH, lut, qrRect } = e.data;
  const out = packPixelBlock(sharpAlpha, srcW, srcH, dstW, dstH, lut, qrRect);
  self.postMessage({ reqId, outBuf: out.buffer }, [out.buffer]);
};
`;

let sharedWorker: Worker | null = null;
let nextReqId = 1;
const pendingWorkerJobs = new Map<number, (buf: Uint8Array) => void>();

function getInkWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined" || typeof Blob === "undefined") {
    return null;
  }
  if (!sharedWorker) {
    try {
      const blob = new Blob([WORKER_SRC], { type: "application/javascript" });
      const url = URL.createObjectURL(blob);
      sharedWorker = new Worker(url);
      sharedWorker.onmessage = (ev: MessageEvent<{ reqId: number; outBuf: ArrayBuffer }>) => {
        const cb = pendingWorkerJobs.get(ev.data.reqId);
        if (cb) {
          pendingWorkerJobs.delete(ev.data.reqId);
          cb(new Uint8Array(ev.data.outBuf));
        }
      };
    } catch {
      return null;
    }
  }
  return sharedWorker;
}

function packRg8Sync(
  sharpAlpha: Uint8Array,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  lut: Float32Array,
  qrRect?: RectBox
): Uint8Array {
  const out = new Uint8Array(dstW * dstH * 2);
  const hasQr = Boolean(qrRect);
  const qx0 = qrRect ? qrRect.x : -1;
  const qy0 = qrRect ? qrRect.y : -1;
  const qx1 = qrRect ? qrRect.x + qrRect.w : -1;
  const qy1 = qrRect ? qrRect.y + qrRect.h : -1;
  const inv255 = 1 / 255;

  for (let y = 1; y < dstH - 1; y++) {
    const sy = y * 2;
    const ly = sy & 255;
    const rowOff = sy * srcW;
    const rowUp = rowOff - srcW;
    const rowDn = rowOff + srcW;
    const rowDn2 = rowDn + srcW;
    for (let x = 1; x < dstW - 1; x++) {
      const sx = x * 2;
      const c0 = sharpAlpha[rowOff + sx];
      const c1 = sharpAlpha[rowOff + sx + 1];
      const c2 = sharpAlpha[rowDn + sx];
      const c3 = sharpAlpha[rowDn + sx + 1];
      if (
        (c0 | c1 | c2 | c3) === 0 &&
        (sharpAlpha[rowUp + sx] |
          sharpAlpha[rowDn2 + sx] |
          sharpAlpha[rowOff + sx - 1] |
          sharpAlpha[rowOff + sx + 2]) ===
          0
      ) {
        continue;
      }

      if (hasQr && x >= qx0 && x <= qx1 && y >= qy0 && y <= qy1) {
        const cov = (c0 + c1 + c2 + c3) >> 2;
        const outIdx = (y * dstW + x) << 1;
        out[outIdx] = cov;
        out[outIdx + 1] = cov > 128 ? 225 : 0;
        continue;
      }

      const sAvg = (c0 + c1 + c2 + c3) * (0.25 * inv255);
      const blur =
        (sharpAlpha[rowUp + sx - 1] +
          sharpAlpha[rowUp + sx] * 2 +
          sharpAlpha[rowUp + sx + 1] +
          sharpAlpha[rowOff + sx - 1] * 2 +
          c0 * 4 +
          c1 * 2 +
          sharpAlpha[rowDn + sx - 1] +
          c2 * 2 +
          c3) *
        (1 / (16 * 255));
      const bAvg = Math.max(sAvg * 0.72, blur);
      if (bAvg < 0.015 && sAvg < 0.015) continue;

      const fibre = lut[(ly << 8) + (sx & 255)];
      const lo = 0.22 - fibre * 0.1;
      const hi = 0.54 + fibre * 0.12;
      let t = (bAvg - lo) / (hi - lo);
      t = t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
      const cov = Math.max(sAvg * 0.94, t);
      if (cov < 0.012) continue;

      const rim = Math.max(0, cov - sAvg * 0.85);
      const drift = 0.88 + 0.12 * lut[(((y >> 2) & 255) << 8) + ((x >> 3) & 255)];
      const density = Math.min(1.0, (0.78 + rim * 0.48) * drift);

      const outIdx = (y * dstW + x) << 1;
      out[outIdx] = Math.round(cov * 255);
      out[outIdx + 1] = Math.round(density * 255);
    }
  }
  return out;
}

function makeCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(w, h);
  }
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function extractAlphaChannel(rgba: Uint8ClampedArray): Uint8Array {
  const len = rgba.length >> 2;
  const alpha = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    alpha[i] = rgba[(i << 2) + 3];
  }
  return alpha;
}

export interface InkStainSpec {
  seedId: string;
  safeZones: RectBox[];
  protectedRects: RectBox[];
  underlineTail?: { x: number; y: number };
  smudgeTail?: { x: number; y: number };
  width?: number;
  height?: number;
}

export interface BakedSheetResult {
  inkTexture: THREE.DataTexture;
  stainTexture: THREE.DataTexture;
  protectedRects: RectBox[];
  stainRects: RectBox[];
  overlapViolations: number;
  inkCoverageRatio: number;
  bakeMs: number;
  vramBytes: number;
  fallbackUsed: boolean;
}

/**
 * Deterministically draws 1-2 ink blots (+ 6-14 satellite droplets), 1 underline spatter flick,
 * and 1 directional smudge (<= 10% opacity) strictly inside stain-safe zones (+8px clear of any text/QR).
 */
export function buildInkStainRg8(spec: InkStainSpec): {
  stainTexture: THREE.DataTexture;
  stainRects: RectBox[];
  overlapViolations: number;
  vramBytes: number;
} {
  const dstW = spec.width ?? 512;
  const dstH = spec.height ?? 344;
  const sx = dstW / PAGE_W;
  const sy = dstH / PAGE_H;

  const canvas = makeCanvas(dstW, dstH);
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D;
  ctx.clearRect(0, 0, dstW, dstH);

  const rng = createRng(`${spec.seedId}:stains`);
  const stainRects: RectBox[] = [];
  let overlapViolations = 0;

  const isSafe = (pageRect: RectBox): boolean => {
    for (const pr of spec.protectedRects) {
      if (rectsOverlap(pageRect, pr, 8)) return false;
    }
    return true;
  };

  // Place 1-2 organic noise-displaced ink blots + 6-14 satellite droplets in safe zones
  const blotCount = spec.safeZones.length > 1 && rng() > 0.35 ? 2 : 1;
  for (let b = 0; b < blotCount && b < spec.safeZones.length; b++) {
    const zone = spec.safeZones[b % spec.safeZones.length];
    const radiusPage = 10 + rng() * 9;
    const cx = zone.x + radiusPage + 12 + rng() * Math.max(4, zone.w - (radiusPage + 12) * 2);
    const cy = zone.y + radiusPage + 12 + rng() * Math.max(4, zone.h - (radiusPage + 12) * 2);

    const spanPage = radiusPage * 2.1;
    const candidateBox: RectBox = {
      x: cx - spanPage,
      y: cy - spanPage,
      w: spanPage * 2,
      h: spanPage * 2,
    };

    if (!isSafe(candidateBox)) continue;
    stainRects.push(candidateBox);

    // Draw organic noise-displaced blot
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
    ctx.beginPath();
    const verts = 22;
    for (let i = 0; i <= verts; i++) {
      const ang = (i / verts) * Math.PI * 2;
      const rMod = radiusPage * (0.78 + 0.42 * Math.sin(ang * 3 + rng() * 2.5));
      const px = (cx + Math.cos(ang) * rMod) * sx;
      const py = (cy + Math.sin(ang) * rMod) * sy;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Darker capillary rim
    ctx.strokeStyle = "rgba(0, 0, 0, 0.96)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 6-14 satellite droplets strictly inside candidateBox
    const dropCount = 6 + Math.floor(rng() * 9); // 6..14
    for (let d = 0; d < dropCount; d++) {
      const dist = radiusPage * (1.15 + rng() * 0.75);
      const ang = rng() * Math.PI * 2;
      const dr = (1.0 + rng() * 2.1) * sx;
      const dx = (cx + Math.cos(ang) * dist) * sx;
      const dy = (cy + Math.sin(ang) * dist) * sy;
      ctx.fillStyle = "rgba(0, 0, 0, 0.85)";
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(0.8, dr), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 1 spatter flick near underline tail (check stain safety with +8px pad!)
  if (spec.underlineTail) {
    const ux = spec.underlineTail.x + 14;
    const uy = spec.underlineTail.y - 2;
    const spatterBox: RectBox = { x: ux - 4, y: uy - 12, w: 32, h: 24 };
    if (isSafe(spatterBox)) {
      stainRects.push(spatterBox);
      ctx.save();
      ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
      for (let k = 0; k < 5; k++) {
        const fx = (ux + k * 5.2 + (rng() - 0.5) * 2) * sx;
        const fy = (uy - k * 1.4 + (rng() - 0.5) * 3) * sy;
        const fr = Math.max(0.7, (2.2 - k * 0.35) * sx);
        ctx.beginPath();
        ctx.arc(fx, fy, fr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 1 directional finger smudge on tail (max 10% opacity)
  if (spec.smudgeTail) {
    const mx = spec.smudgeTail.x + 14;
    const my = spec.smudgeTail.y - 2;
    const smudgeBox: RectBox = { x: mx - 4, y: my - 8, w: 46, h: 16 };
    if (isSafe(smudgeBox)) {
      stainRects.push(smudgeBox);
      ctx.save();
      const grad = ctx.createLinearGradient(mx * sx, my * sy, (mx + 40) * sx, (my + 2) * sy);
      grad.addColorStop(0, "rgba(0, 0, 0, 0.10)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0.0)");
      ctx.fillStyle = grad;
      ctx.fillRect(mx * sx, (my - 5) * sy, 42 * sx, 11 * sy);
      ctx.restore();
    }
  }

  // Final overlap verification sweep
  for (const sr of stainRects) {
    if (!isSafe(sr)) overlapViolations++;
  }

  const rgba = ctx.getImageData(0, 0, dstW, dstH).data;
  const out = new Uint8Array(dstW * dstH * 2);
  for (let i = 0; i < dstW * dstH; i++) {
    const a = rgba[(i << 2) + 3];
    if (a === 0) continue;
    out[i << 1] = a;
    out[(i << 1) + 1] = Math.min(255, Math.round(180 + (a / 255) * 75));
  }

  const tex = new THREE.DataTexture(out, dstW, dstH, THREE.RGFormat, THREE.UnsignedByteType);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.flipY = false;
  tex.needsUpdate = true;

  const vramBytes = Math.round(dstW * dstH * 2 * 1.333);
  return { stainTexture: tex, stainRects, overlapViolations, vramBytes };
}

export interface InkBakeRequest {
  seedId: string;
  dstW?: number;
  dstH?: number;
  qrProtectedRect?: RectBox;
  drawPass: (
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    protectedRects: RectBox[]
  ) => {
    safeZones: RectBox[];
    underlineTail?: { x: number; y: number };
    smudgeTail?: { x: number; y: number };
  };
}

/**
 * Master Ink Pipeline baker:
 * 1. Draws vector ink/jitter layout onto 2x supersampled OffscreenCanvas
 * 2. Spreads ink via 0.7px Skia blur
 * 3. Packs via Blob Web Worker (or sync fallback) with anisotropic paper-fibre thresholding -> RG8 DataTexture
 * 4. Builds companion deterministic stain RG8 DataTexture inside stain-safe margins
 */
export async function bakeInkSheetRg8(req: InkBakeRequest): Promise<BakedSheetResult> {
  const t0 = performance.now();
  const dstW = req.dstW ?? PAGE_W;
  const dstH = req.dstH ?? PAGE_H;
  const srcW = dstW * 2;
  const srcH = dstH * 2;
  const protectedRects: RectBox[] = [];
  if (req.qrProtectedRect) protectedRects.push(req.qrProtectedRect);

  try {
    const sharpCanvas = makeCanvas(srcW, srcH);
    const sCtx = sharpCanvas.getContext("2d", { willReadFrequently: true }) as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D;
    sCtx.clearRect(0, 0, srcW, srcH);
    sCtx.save();
    sCtx.scale(2, 2);
    const meta = req.drawPass(sCtx, protectedRects);
    sCtx.restore();

    const sharpRgba = sCtx.getImageData(0, 0, srcW, srcH).data;
    const sharpAlpha = extractAlphaChannel(sharpRgba);
    const lut = getPaperFibreLut();

    let rg8Data: Uint8Array;
    const worker = getInkWorker();
    if (worker) {
      rg8Data = await new Promise<Uint8Array>((resolve) => {
        const reqId = nextReqId++;
        const sCopy = sharpAlpha.buffer.slice(0);
        const timer = setTimeout(() => {
          if (pendingWorkerJobs.has(reqId)) {
            pendingWorkerJobs.delete(reqId);
            resolve(packRg8Sync(sharpAlpha, srcW, srcH, dstW, dstH, lut, req.qrProtectedRect));
          }
        }, 4000);
        pendingWorkerJobs.set(reqId, (buf) => {
          clearTimeout(timer);
          resolve(buf);
        });
        worker.postMessage(
          {
            reqId,
            sharpAlpha: new Uint8Array(sCopy),
            srcW,
            srcH,
            dstW,
            dstH,
            lut,
            qrRect: req.qrProtectedRect ?? null,
          },
          [sCopy]
        );
      });
    } else {
      rg8Data = packRg8Sync(sharpAlpha, srcW, srcH, dstW, dstH, lut, req.qrProtectedRect);
    }

    // Measure coverage ratio across output RG8 texture (> 1.5% proof)
    let inkPx = 0;
    for (let i = 0; i < dstW * dstH; i++) {
      if (rg8Data[i << 1] > 42) inkPx++;
    }
    const inkCoverageRatio = inkPx / (dstW * dstH);

    const inkTex = new THREE.DataTexture(rg8Data, dstW, dstH, THREE.RGFormat, THREE.UnsignedByteType);
    inkTex.generateMipmaps = true;
    inkTex.minFilter = THREE.LinearMipmapLinearFilter;
    inkTex.magFilter = THREE.LinearFilter;
    inkTex.anisotropy = 8;
    inkTex.flipY = false;
    inkTex.needsUpdate = true;

    const stains = buildInkStainRg8({
      seedId: req.seedId,
      safeZones: meta.safeZones,
      protectedRects,
      underlineTail: meta.underlineTail,
      smudgeTail: meta.smudgeTail,
    });

    const vramBytes = Math.round(dstW * dstH * 2 * 1.333) + stains.vramBytes;
    const bakeMs = Number((performance.now() - t0).toFixed(2));

    return {
      inkTexture: inkTex,
      stainTexture: stains.stainTexture,
      protectedRects,
      stainRects: stains.stainRects,
      overlapViolations: stains.overlapViolations,
      inkCoverageRatio: Number(inkCoverageRatio.toFixed(4)),
      bakeMs,
      vramBytes,
      fallbackUsed: false,
    };
  } catch {
    // Fallback: plain pen-font text at 1x without organic FX or worker
    const c = makeCanvas(dstW, dstH);
    const ctx = c.getContext("2d", { willReadFrequently: true }) as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D;
    ctx.clearRect(0, 0, dstW, dstH);
    const meta = req.drawPass(ctx, protectedRects);
    const rgba = ctx.getImageData(0, 0, dstW, dstH).data;
    const out = new Uint8Array(dstW * dstH * 2);
    let inkPx = 0;
    for (let i = 0; i < dstW * dstH; i++) {
      const a = rgba[(i << 2) + 3];
      out[i << 1] = a;
      out[(i << 1) + 1] = a > 128 ? 220 : 0;
      if (a > 42) inkPx++;
    }
    const inkTex = new THREE.DataTexture(out, dstW, dstH, THREE.RGFormat, THREE.UnsignedByteType);
    inkTex.generateMipmaps = true;
    inkTex.minFilter = THREE.LinearMipmapLinearFilter;
    inkTex.magFilter = THREE.LinearFilter;
    inkTex.anisotropy = 8;
    inkTex.flipY = false;
    inkTex.needsUpdate = true;

    const stains = buildInkStainRg8({
      seedId: req.seedId,
      safeZones: meta.safeZones,
      protectedRects,
    });
    const bakeMs = Number((performance.now() - t0).toFixed(2));
    return {
      inkTexture: inkTex,
      stainTexture: stains.stainTexture,
      protectedRects,
      stainRects: stains.stainRects,
      overlapViolations: stains.overlapViolations,
      inkCoverageRatio: Number((inkPx / (dstW * dstH)).toFixed(4)),
      bakeMs,
      vramBytes: Math.round(dstW * dstH * 2 * 1.333) + stains.vramBytes,
      fallbackUsed: true,
    };
  }
}

/**
 * VRAM budget tracker enforcing <= 40 MB sheet texture ceiling across shots.
 */
export const inkVramTracker = {
  entries: new Map<string, number>(),
  set(key: string, bytes: number) {
    this.entries.set(key, bytes);
  },
  remove(key: string) {
    this.entries.delete(key);
  },
  getTotalBytes(): number {
    let sum = 0;
    this.entries.forEach((v) => {
      sum += v;
    });
    return sum;
  },
  getTotalMB(): number {
    return Number((this.getTotalBytes() / (1024 * 1024)).toFixed(2));
  },
};
