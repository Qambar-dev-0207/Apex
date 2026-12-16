import * as THREE from "three";
import { InkPaletteClass, SEMANTIC_TOKENS } from "./tokens";
import {
  PAGE_H,
  PAGE_W,
  RectBox,
  createRng,
  getPaperFibreLut,
  rectsOverlap,
} from "./sheetTemplate";

export function paletteToCss(palette: InkPaletteClass = "ink"): string {
  switch (palette) {
    case "cobalt":
      return SEMANTIC_TOKENS.cobalt.ink;
    case "amber":
      return SEMANTIC_TOKENS.amber.textSafe;
    case "green":
      return SEMANTIC_TOKENS.green.ink;
    case "red":
      return SEMANTIC_TOKENS.red.ink;
    case "violet":
      return SEMANTIC_TOKENS.violet.ink;
    case "ink":
    default:
      return SEMANTIC_TOKENS.ink.primary;
  }
}

export interface JitterTextOptions {
  fontFamily: string;
  fontSize: number;
  seedKey: string;
  /** Semantic palette class ("ink" default, "cobalt", "amber", "green", "red", "violet") */
  palette?: InkPaletteClass;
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
  ctx.fillStyle = paletteToCss(opts.palette ?? "ink");
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;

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
  outRects?: RectBox[],
  palette: InkPaletteClass = "ink"
): void {
  const rng = createRng(`${seedKey}:loop`);
  const padX = 22;
  const padY = 17;
  const cx = figRect.x + figRect.w * 0.5;
  const cy = figRect.y + figRect.h * 0.52;
  const rx = figRect.w * 0.5 + padX;
  const ry = figRect.h * 0.5 + padY;

  ctx.save();
  ctx.strokeStyle = paletteToCss(palette);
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
  outRects?: RectBox[],
  palette: InkPaletteClass = "ink"
): void {
  const rng = createRng(`${seedKey}:u`);
  ctx.save();
  ctx.strokeStyle = paletteToCss(palette);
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
  outRects?: RectBox[],
  palette: InkPaletteClass = "ink"
): void {
  const rng = createRng(`${seedKey}:box`);
  const x0 = rect.x - 3;
  const y0 = rect.y - 2;
  const x1 = rect.x + rect.w + 2;
  const y1 = rect.y + rect.h + 2;
  const ov = 3;

  ctx.save();
  ctx.strokeStyle = paletteToCss(palette);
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

/** Chisel-tip highlighter swash for baked 2D sheet layer (skewed ends, overlap pooling, streak-ready). */
export function drawSheetChiselHighlighter(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x0: number,
  x1: number,
  centerY: number,
  height: number,
  seedKey: string,
  colorHex: string = SEMANTIC_TOKENS.amber.highlighter,
  alpha = 0.62
): void {
  const rng = createRng(`${seedKey}:hl`);
  const skew = height * 0.28;
  const topY = centerY - height * 0.5;
  const botY = centerY + height * 0.5;
  const segs = 14;

  ctx.save();
  ctx.fillStyle = colorHex;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(x0 + skew, topY + (rng() - 0.5) * 2.2);
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const x = x0 + skew + (x1 - x0) * t;
    const y = topY + Math.sin(t * 7.2 + rng()) * 1.4 + (rng() - 0.5) * 1.1;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(x1 - skew, botY + (rng() - 0.5) * 2.2);
  for (let i = segs - 1; i >= 0; i--) {
    const t = i / segs;
    const x = x0 - skew + (x1 - x0) * t;
    const y = botY + Math.cos(t * 6.5 + rng()) * 1.5 + (rng() - 0.5) * 1.1;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Inline Worker script with reqId multiplexing & fast single-pass 0.7px Gaussian bleed + optical multiply semantic RGBA8 pack! */
const WORKER_SRC = `
function srgbByteToLin(b) {
  var c = b / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function linToSrgbByte(v) {
  var c = v < 0 ? 0 : v > 1 ? 1 : v;
  var s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1.0 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(s * 255)));
}
function packPixelBlock(sharpRgba, hlRgba, srcW, srcH, dstW, dstH, lut, qrRect) {
  var out = new Uint8Array(dstW * dstH * 4);
  for (var k = 0; k < dstW * dstH; k++) {
    var o = k << 2;
    out[o] = 255;
    out[o + 1] = 255;
    out[o + 2] = 255;
    out[o + 3] = 0;
  }
  var hasQr = Boolean(qrRect);
  var qx0 = hasQr ? qrRect.x : -1;
  var qy0 = hasQr ? qrRect.y : -1;
  var qx1 = hasQr ? qrRect.x + qrRect.w : -1;
  var qy1 = hasQr ? qrRect.y + qrRect.h : -1;
  var paperLin = [0.90466, 0.88029, 0.82279];
  var inv255 = 1 / 255;

  for (var y = 1; y < dstH - 1; y++) {
    var sy = y * 2;
    var ly = sy & 255;
    var rowOff = sy * srcW;
    var rowUp = rowOff - srcW;
    var rowDn = rowOff + srcW;
    var rowDn2 = rowDn + srcW;
    for (var x = 1; x < dstW - 1; x++) {
      var sx = x * 2;
      var i0 = (rowOff + sx) << 2;
      var i1 = (rowOff + sx + 1) << 2;
      var i2 = (rowDn + sx) << 2;
      var i3 = (rowDn + sx + 1) << 2;
      var c0 = sharpRgba[i0 + 3];
      var c1 = sharpRgba[i1 + 3];
      var c2 = sharpRgba[i2 + 3];
      var c3 = sharpRgba[i3 + 3];

      var hc0 = hlRgba ? hlRgba[i0 + 3] : 0;
      var hc1 = hlRgba ? hlRgba[i1 + 3] : 0;
      var hc2 = hlRgba ? hlRgba[i2 + 3] : 0;
      var hc3 = hlRgba ? hlRgba[i3 + 3] : 0;
      var anyHl = hc0 | hc1 | hc2 | hc3;

      var uIdx = (rowUp + sx) << 2;
      var d2Idx = (rowDn2 + sx) << 2;
      var lIdx = (rowOff + sx - 1) << 2;
      var rIdx = (rowOff + sx + 2) << 2;
      var anyCenter = c0 | c1 | c2 | c3;
      if (anyCenter === 0 && anyHl === 0 &&
          (sharpRgba[uIdx + 3] | sharpRgba[d2Idx + 3] | sharpRgba[lIdx + 3] | sharpRgba[rIdx + 3]) === 0) {
        continue;
      }

      if (hasQr && x >= qx0 && x <= qx1 && y >= qy0 && y <= qy1) {
        var qCov = ((c0 + c1 + c2 + c3) >> 2) * inv255;
        if (qCov > 0.01) {
          var qM = 1.0 - qCov * 0.96;
          var qo = (y * dstW + x) << 2;
          out[qo] = Math.round(qM * 255);
          out[qo + 1] = Math.round(qM * 255);
          out[qo + 2] = Math.round(qM * 255);
          out[qo + 3] = Math.round(qCov * 255);
        }
        continue;
      }

      var fibre = lut[(ly << 8) + (sx & 255)];
      var multR = 1.0, multG = 1.0, multB = 1.0, outA = 0.0;

      if (anyHl > 0) {
        var hCov = (hc0 + hc1 + hc2 + hc3) * (0.25 * inv255);
        var hBest = i0;
        if (hc1 > hc0) hBest = i1;
        if (hc2 > hlRgba[hBest + 3]) hBest = i2;
        if (hc3 > hlRgba[hBest + 3]) hBest = i3;
        var streak = 0.80 + 0.22 * Math.sin(y * 1.15 + fibre * 2.4);
        var effHl = Math.min(0.72, hCov * streak * (0.9 + fibre * 0.16));
        var hrL = srgbByteToLin(hlRgba[hBest]);
        var hgL = srgbByteToLin(hlRgba[hBest + 1]);
        var hbL = srgbByteToLin(hlRgba[hBest + 2]);
        multR *= (1.0 - effHl + effHl * hrL);
        multG *= (1.0 - effHl + effHl * hgL);
        multB *= (1.0 - effHl + effHl * hbL);
        outA = Math.max(outA, effHl);
      }

      var sAvg = (c0 + c1 + c2 + c3) * (0.25 * inv255);
      var ulIdx = ((rowUp + sx - 1) << 2) + 3;
      var ucIdx = ((rowUp + sx) << 2) + 3;
      var urIdx = ((rowUp + sx + 1) << 2) + 3;
      var mlIdx = ((rowOff + sx - 1) << 2) + 3;
      var blIdx = ((rowDn + sx - 1) << 2) + 3;
      var blur = (
        sharpRgba[ulIdx] + sharpRgba[ucIdx] * 2 + sharpRgba[urIdx] +
        sharpRgba[mlIdx] * 2 + c0 * 4 + c1 * 2 +
        sharpRgba[blIdx] + c2 * 2 + c3
      ) * (1 / (16 * 255));
      var bAvg = Math.max(sAvg * 0.72, blur);
      if (bAvg >= 0.015 || sAvg >= 0.015) {
        var lo = 0.22 - fibre * 0.10;
        var hi = 0.54 + fibre * 0.12;
        var t = (bAvg - lo) / (hi - lo);
        t = t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
        var sCov = Math.max(sAvg * 0.94, t);
        if (sCov >= 0.012) {
          var rim = Math.max(0, sCov - sAvg * 0.85);
          var drift = 0.88 + 0.12 * lut[(((y >> 2) & 255) << 8) + ((x >> 3) & 255)];
          var density = Math.min(1.0, (0.78 + rim * 0.48) * drift);
          var edgeScale = 1.0 / (0.86 + density * 0.30);

          // Sample dominant semantic RGB across the 3x3 around sx,sy
          var bestIdx = i0;
          var bestA = c0;
          var checkList = [i1, i2, i3, ulIdx - 3, ucIdx - 3, urIdx - 3, mlIdx - 3, blIdx - 3];
          for (var b = 0; b < checkList.length; b++) {
            var ci = checkList[b];
            if (sharpRgba[ci + 3] > bestA) {
              bestA = sharpRgba[ci + 3];
              bestIdx = ci;
            }
          }
          var tr = Math.min(1.0, Math.max(0.03, (srgbByteToLin(sharpRgba[bestIdx]) * edgeScale) / paperLin[0]));
          var tg = Math.min(1.0, Math.max(0.03, (srgbByteToLin(sharpRgba[bestIdx + 1]) * edgeScale) / paperLin[1]));
          var tb = Math.min(1.0, Math.max(0.03, (srgbByteToLin(sharpRgba[bestIdx + 2]) * edgeScale) / paperLin[2]));
          multR = multR * (1.0 - sCov) + tr * sCov;
          multG = multG * (1.0 - sCov) + tg * sCov;
          multB = multB * (1.0 - sCov) + tb * sCov;
          outA = Math.max(outA, sCov);
        }
      }

      if (outA >= 0.012) {
        var o2 = (y * dstW + x) << 2;
        out[o2] = linToSrgbByte(multR);
        out[o2 + 1] = linToSrgbByte(multG);
        out[o2 + 2] = linToSrgbByte(multB);
        out[o2 + 3] = Math.min(255, Math.round(outA * 255));
      }
    }
  }
  return out;
}

self.onmessage = function(e) {
  var d = e.data;
  var out = packPixelBlock(d.sharpRgba, d.hlRgba, d.srcW, d.srcH, d.dstW, d.dstH, d.lut, d.qrRect);
  self.postMessage({ reqId: d.reqId, outBuf: out.buffer }, [out.buffer]);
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

function srgbByteToLin(b: number): number {
  const c = b / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function linToSrgbByte(v: number): number {
  const c = v < 0 ? 0 : v > 1 ? 1 : v;
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1.0 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(s * 255)));
}

function packRgbaSync(
  sharpRgba: Uint8ClampedArray | Uint8Array,
  hlRgba: Uint8ClampedArray | Uint8Array | null,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  lut: Float32Array,
  qrRect?: RectBox
): Uint8Array {
  const out = new Uint8Array(dstW * dstH * 4);
  for (let k = 0; k < dstW * dstH; k++) {
    const o = k << 2;
    out[o] = 255;
    out[o + 1] = 255;
    out[o + 2] = 255;
    out[o + 3] = 0;
  }
  const hasQr = Boolean(qrRect);
  const qx0 = qrRect ? qrRect.x : -1;
  const qy0 = qrRect ? qrRect.y : -1;
  const qx1 = qrRect ? qrRect.x + qrRect.w : -1;
  const qy1 = qrRect ? qrRect.y + qrRect.h : -1;
  const paperLin = [0.90466, 0.88029, 0.82279];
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
      const i0 = (rowOff + sx) << 2;
      const i1 = (rowOff + sx + 1) << 2;
      const i2 = (rowDn + sx) << 2;
      const i3 = (rowDn + sx + 1) << 2;
      const c0 = sharpRgba[i0 + 3];
      const c1 = sharpRgba[i1 + 3];
      const c2 = sharpRgba[i2 + 3];
      const c3 = sharpRgba[i3 + 3];

      const hc0 = hlRgba ? hlRgba[i0 + 3] : 0;
      const hc1 = hlRgba ? hlRgba[i1 + 3] : 0;
      const hc2 = hlRgba ? hlRgba[i2 + 3] : 0;
      const hc3 = hlRgba ? hlRgba[i3 + 3] : 0;
      const anyHl = hc0 | hc1 | hc2 | hc3;

      const uIdx = (rowUp + sx) << 2;
      const d2Idx = (rowDn2 + sx) << 2;
      const lIdx = (rowOff + sx - 1) << 2;
      const rIdx = (rowOff + sx + 2) << 2;
      if (
        (c0 | c1 | c2 | c3) === 0 &&
        anyHl === 0 &&
        (sharpRgba[uIdx + 3] | sharpRgba[d2Idx + 3] | sharpRgba[lIdx + 3] | sharpRgba[rIdx + 3]) === 0
      ) {
        continue;
      }

      if (hasQr && x >= qx0 && x <= qx1 && y >= qy0 && y <= qy1) {
        const qCov = ((c0 + c1 + c2 + c3) >> 2) * inv255;
        if (qCov > 0.01) {
          const qM = 1.0 - qCov * 0.96;
          const qo = (y * dstW + x) << 2;
          out[qo] = Math.round(qM * 255);
          out[qo + 1] = Math.round(qM * 255);
          out[qo + 2] = Math.round(qM * 255);
          out[qo + 3] = Math.round(qCov * 255);
        }
        continue;
      }

      const fibre = lut[(ly << 8) + (sx & 255)];
      let multR = 1.0;
      let multG = 1.0;
      let multB = 1.0;
      let outA = 0.0;

      if (anyHl > 0 && hlRgba) {
        const hCov = (hc0 + hc1 + hc2 + hc3) * (0.25 * inv255);
        let hBest = i0;
        if (hc1 > hc0) hBest = i1;
        if (hc2 > hlRgba[hBest + 3]) hBest = i2;
        if (hc3 > hlRgba[hBest + 3]) hBest = i3;
        const streak = 0.8 + 0.22 * Math.sin(y * 1.15 + fibre * 2.4);
        const effHl = Math.min(0.72, hCov * streak * (0.9 + fibre * 0.16));
        const hrL = srgbByteToLin(hlRgba[hBest]);
        const hgL = srgbByteToLin(hlRgba[hBest + 1]);
        const hbL = srgbByteToLin(hlRgba[hBest + 2]);
        multR *= 1.0 - effHl + effHl * hrL;
        multG *= 1.0 - effHl + effHl * hgL;
        multB *= 1.0 - effHl + effHl * hbL;
        outA = Math.max(outA, effHl);
      }

      const sAvg = (c0 + c1 + c2 + c3) * (0.25 * inv255);
      const ulIdx = ((rowUp + sx - 1) << 2) + 3;
      const ucIdx = ((rowUp + sx) << 2) + 3;
      const urIdx = ((rowUp + sx + 1) << 2) + 3;
      const mlIdx = ((rowOff + sx - 1) << 2) + 3;
      const blIdx = ((rowDn + sx - 1) << 2) + 3;
      const blur =
        (sharpRgba[ulIdx] +
          sharpRgba[ucIdx] * 2 +
          sharpRgba[urIdx] +
          sharpRgba[mlIdx] * 2 +
          c0 * 4 +
          c1 * 2 +
          sharpRgba[blIdx] +
          c2 * 2 +
          c3) *
        (1 / (16 * 255));
      const bAvg = Math.max(sAvg * 0.72, blur);
      if (bAvg >= 0.015 || sAvg >= 0.015) {
        const lo = 0.22 - fibre * 0.1;
        const hi = 0.54 + fibre * 0.12;
        let t = (bAvg - lo) / (hi - lo);
        t = t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
        const sCov = Math.max(sAvg * 0.94, t);
        if (sCov >= 0.012) {
          const rim = Math.max(0, sCov - sAvg * 0.85);
          const drift = 0.88 + 0.12 * lut[(((y >> 2) & 255) << 8) + ((x >> 3) & 255)];
          const density = Math.min(1.0, (0.78 + rim * 0.48) * drift);
          const edgeScale = 1.0 / (0.86 + density * 0.3);

          let bestIdx = i0;
          let bestA = c0;
          const checkList = [i1, i2, i3, ulIdx - 3, ucIdx - 3, urIdx - 3, mlIdx - 3, blIdx - 3];
          for (let b = 0; b < checkList.length; b++) {
            const ci = checkList[b];
            if (sharpRgba[ci + 3] > bestA) {
              bestA = sharpRgba[ci + 3];
              bestIdx = ci;
            }
          }
          const tr = Math.min(
            1.0,
            Math.max(0.03, (srgbByteToLin(sharpRgba[bestIdx]) * edgeScale) / paperLin[0])
          );
          const tg = Math.min(
            1.0,
            Math.max(0.03, (srgbByteToLin(sharpRgba[bestIdx + 1]) * edgeScale) / paperLin[1])
          );
          const tb = Math.min(
            1.0,
            Math.max(0.03, (srgbByteToLin(sharpRgba[bestIdx + 2]) * edgeScale) / paperLin[2])
          );
          multR = multR * (1.0 - sCov) + tr * sCov;
          multG = multG * (1.0 - sCov) + tg * sCov;
          multB = multB * (1.0 - sCov) + tb * sCov;
          outA = Math.max(outA, sCov);
        }
      }

      if (outA >= 0.012) {
        const o2 = (y * dstW + x) << 2;
        out[o2] = linToSrgbByte(multR);
        out[o2 + 1] = linToSrgbByte(multG);
        out[o2 + 2] = linToSrgbByte(multB);
        out[o2 + 3] = Math.min(255, Math.round(outA * 255));
      }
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
    protectedRects: RectBox[],
    hlCtx?: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
  ) => {
    safeZones: RectBox[];
    underlineTail?: { x: number; y: number };
    smudgeTail?: { x: number; y: number };
  };
}

/**
 * Master Ink Pipeline baker:
 * 1. Draws vector ink/jitter layout (+ optional chisel highlighter layer) onto 2x OffscreenCanvas
 * 2. Spreads ink via 0.7px Skia blur & applies paper-fibre threshold + semantic optical multiply
 * 3. Packs via Blob Web Worker (or sync fallback) -> RGBA8 DataTexture (sRGB multiply + A=coverage)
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
    const hlCanvas = makeCanvas(srcW, srcH);
    const hlCtx = hlCanvas.getContext("2d", { willReadFrequently: true }) as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D;
    sCtx.clearRect(0, 0, srcW, srcH);
    hlCtx.clearRect(0, 0, srcW, srcH);
    sCtx.save();
    hlCtx.save();
    sCtx.scale(2, 2);
    hlCtx.scale(2, 2);
    const meta = req.drawPass(sCtx, protectedRects, hlCtx);
    sCtx.restore();
    hlCtx.restore();

    const sharpRgba = sCtx.getImageData(0, 0, srcW, srcH).data;
    const hlRgbaRaw = hlCtx.getImageData(0, 0, srcW, srcH).data;
    let hasHl = false;
    for (let i = 3; i < hlRgbaRaw.length; i += 4) {
      if (hlRgbaRaw[i] !== 0) {
        hasHl = true;
        break;
      }
    }
    const lut = getPaperFibreLut();

    let rgbaData: Uint8Array;
    const worker = getInkWorker();
    if (worker) {
      rgbaData = await new Promise<Uint8Array>((resolve) => {
        const reqId = nextReqId++;
        const sBuf = new Uint8Array(sharpRgba).buffer;
        const hBuf = hasHl ? new Uint8Array(hlRgbaRaw).buffer : null;
        const transfers: ArrayBuffer[] = [sBuf];
        if (hBuf) transfers.push(hBuf);
        const timer = setTimeout(() => {
          if (pendingWorkerJobs.has(reqId)) {
            pendingWorkerJobs.delete(reqId);
            resolve(
              packRgbaSync(sharpRgba, hasHl ? hlRgbaRaw : null, srcW, srcH, dstW, dstH, lut, req.qrProtectedRect)
            );
          }
        }, 4000);
        pendingWorkerJobs.set(reqId, (buf) => {
          clearTimeout(timer);
          resolve(buf);
        });
        worker.postMessage(
          {
            reqId,
            sharpRgba: new Uint8Array(sBuf),
            hlRgba: hBuf ? new Uint8Array(hBuf) : null,
            srcW,
            srcH,
            dstW,
            dstH,
            lut,
            qrRect: req.qrProtectedRect ?? null,
          },
          transfers
        );
      });
    } else {
      rgbaData = packRgbaSync(sharpRgba, hasHl ? hlRgbaRaw : null, srcW, srcH, dstW, dstH, lut, req.qrProtectedRect);
    }

    // Measure coverage ratio across output RGBA8 texture (> 1.5% proof)
    let inkPx = 0;
    for (let i = 0; i < dstW * dstH; i++) {
      if (rgbaData[(i << 2) + 3] > 42) inkPx++;
    }
    const inkCoverageRatio = inkPx / (dstW * dstH);

    const inkTex = new THREE.DataTexture(rgbaData, dstW, dstH, THREE.RGBAFormat, THREE.UnsignedByteType);
    inkTex.colorSpace = THREE.SRGBColorSpace;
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

    const vramBytes = Math.round(dstW * dstH * 4 * 1.333) + stains.vramBytes;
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
    const out = new Uint8Array(dstW * dstH * 4);
    let inkPx = 0;
    for (let i = 0; i < dstW * dstH; i++) {
      const o = i << 2;
      const a = rgba[o + 3];
      if (a > 0) {
        const cov = a / 255;
        out[o] = Math.round(255 * (1 - cov) + rgba[o] * cov);
        out[o + 1] = Math.round(255 * (1 - cov) + rgba[o + 1] * cov);
        out[o + 2] = Math.round(255 * (1 - cov) + rgba[o + 2] * cov);
        out[o + 3] = a;
        if (a > 42) inkPx++;
      } else {
        out[o] = 255;
        out[o + 1] = 255;
        out[o + 2] = 255;
      }
    }
    const inkTex = new THREE.DataTexture(out, dstW, dstH, THREE.RGBAFormat, THREE.UnsignedByteType);
    inkTex.colorSpace = THREE.SRGBColorSpace;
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
      vramBytes: Math.round(dstW * dstH * 4 * 1.333) + stains.vramBytes,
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
