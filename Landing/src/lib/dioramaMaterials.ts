import * as THREE from "three";
import { SEMANTIC_TOKENS } from "./tokens";
import {
  BlockStateSkin,
  DRAWER_DATA,
  EXTERNAL_SLIP_DATA,
  FILE_TILE_DATA,
  GATE_DATA,
  ModelRouteKind,
  StepBlockSpec,
} from "./dioramaWorld";

const INK_BLACK = SEMANTIC_TOKENS.ink.primary;
const PAPER_CREAM = SEMANTIC_TOKENS.paper.base;
const PAPER_KRAFT = SEMANTIC_TOKENS.paper.tint;
const PENCIL_GREY = SEMANTIC_TOKENS.ink.pencil;
const RED_PEN = SEMANTIC_TOKENS.red.ink;
const COBALT_INK = SEMANTIC_TOKENS.cobalt.ink;
const COBALT_WASH = SEMANTIC_TOKENS.cobalt.wash;
const AMBER_HL = SEMANTIC_TOKENS.amber.highlighter;
const AMBER_TEXT = SEMANTIC_TOKENS.amber.textSafe;
const GREEN_INK = SEMANTIC_TOKENS.green.ink;
const GREEN_HL = SEMANTIC_TOKENS.green.highlighter;
const GREEN_WASH = SEMANTIC_TOKENS.green.wash;
const GREEN_TEXT = SEMANTIC_TOKENS.green.textSafe;
const VIOLET_INK = SEMANTIC_TOKENS.violet.ink;
const VIOLET_HL = SEMANTIC_TOKENS.violet.highlighter;

/**
 * Baked chisel-tip highlighter mark (multiply at ~60%, skewed ends, 2-3px streak banding,
 * darker overlap caps at start/end). Static on CanvasTextures = zero per-frame overdraw.
 */
export function drawChiselHighlighter2D(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  centerY: number,
  height: number,
  colorHex: string,
  alpha = 0.6
): void {
  const skew = height * 0.24;
  const topY = centerY - height * 0.5;
  const botY = centerY + height * 0.5;

  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = alpha;
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.moveTo(x0 + skew, topY);
  ctx.lineTo(x1 + skew, topY + 1.2);
  ctx.lineTo(x1 - skew * 0.6, botY);
  ctx.lineTo(x0 - skew * 0.8, botY - 1.0);
  ctx.closePath();
  ctx.fill();

  // Overlapping nib pool at stroke ends (darker multiply pass)
  ctx.globalAlpha = Math.min(0.85, alpha * 0.38);
  ctx.fillRect(x0 - 2, topY + 1, 7, height - 2);
  ctx.fillRect(x1 - 5, topY + 1, 7, height - 2);

  // Longitudinal 2-3px chisel bristle streaks
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = INK_BLACK;
  for (let sy = topY + 3; sy < botY - 2; sy += 4.5) {
    ctx.fillRect(x0 + 2, sy, Math.max(8, x1 - x0 - 4), 1.3);
  }
  ctx.restore();
}

function makeCrispTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawPaperBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bg: string = PAPER_CREAM,
  ruled = true
) {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle cotton paper tooth speckles (seeded deterministic)
  ctx.fillStyle = "rgba(21, 27, 40, 0.04)";
  for (let i = 0; i < 64; i++) {
    const sx = ((i * 197 + 31) % 997) / 997 * w;
    const sy = ((i * 313 + 73) % 991) / 991 * h;
    ctx.fillRect(sx, sy, 2, 1.5);
  }

  if (ruled) {
    ctx.strokeStyle = "rgba(82, 87, 96, 0.18)";
    ctx.lineWidth = 2;
    for (let ry = 64; ry < h - 24; ry += 48) {
      ctx.beginPath();
      ctx.moveTo(18, ry);
      ctx.lineTo(w - 18, ry);
      ctx.stroke();
    }
  }
}

function drawTapeStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rotRad: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotRad);
  ctx.fillStyle = "rgba(229, 221, 198, 0.78)";
  ctx.strokeStyle = "rgba(21, 27, 40, 0.28)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

/**
 * Top face CanvasTexture (512x360) for a paper-craft StepBlock.
 * Always high-contrast and crisp; skin modulates ink density, cracks, hatch & stamps.
 */
export function buildStepBlockTopTexture(
  spec: StepBlockSpec,
  skin: BlockStateSkin,
  fillScalar = 1
): THREE.CanvasTexture {
  const w = 512;
  const h = 360;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const isPlanned = skin === "planned";
  const isPinned = skin === "pinned";
  const isRunning = skin === "running";
  const isVerified = skin === "verified";
  const isFailed = skin === "failed";
  const isRestored = skin === "restored";

  // 12-14% semantic tinted paper washes (not flat black slabs; keeps saturation well <= 12% budget)
  const bg = isVerified || isRestored
    ? GREEN_WASH
    : isFailed
    ? SEMANTIC_TOKENS.red.wash
    : isRunning
    ? COBALT_WASH
    : PAPER_CREAM;
  const fg = isPlanned ? PENCIL_GREY : INK_BLACK;

  drawPaperBase(ctx, w, h, bg, true);

  // Crease fold line across lower third (paper-craft origami fold hint)
  ctx.save();
  ctx.strokeStyle = isVerified || isRestored ? "rgba(19, 102, 63, 0.25)" : "rgba(82,87,96,0.22)";
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(22, 268);
  ctx.lineTo(w - 22, 268);
  ctx.stroke();
  ctx.restore();

  // Outer border: semantic stroke + dashed planned cue
  ctx.save();
  ctx.strokeStyle = isFailed
    ? RED_PEN
    : isVerified || isRestored
    ? GREEN_TEXT
    : isRunning
    ? COBALT_INK
    : fg;
  ctx.lineWidth = isPlanned ? 3.5 : 5;
  if (isPlanned) ctx.setLineDash([14, 10]);
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.restore();

  // Masking tape strip on top-left corner edge
  drawTapeStrip(ctx, 78, 22, 92, 24, -0.09);

  // Diagonal cobalt harness hatch progress band during "running"
  if (isRunning && fillScalar > 0.02) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(14, 14, (w - 28) * Math.min(1, fillScalar), h - 28);
    ctx.clip();
    ctx.fillStyle = "rgba(30, 63, 216, 0.14)";
    ctx.fillRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = "rgba(30, 63, 216, 0.36)";
    ctx.lineWidth = 2.5;
    for (let sx = -h; sx < w + h; sx += 18) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + h, h);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Step numeral badge + readable step label (crisp high-contrast glyph size)
  ctx.fillStyle = isRunning ? COBALT_INK : isVerified || isRestored ? GREEN_TEXT : fg;
  ctx.font = '700 44px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`0${spec.id}`, 34, 92);

  // Separator line
  ctx.strokeStyle = isVerified || isRestored ? "rgba(19,102,63,0.3)" : "rgba(20,17,15,0.25)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(34, 110);
  ctx.lineTo(w - 34, 110);
  ctx.stroke();

  // Step name (Pen Print / legible high-contrast display ink)
  ctx.fillStyle = fg;
  ctx.font = '700 58px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText(spec.label, 34, 200);

  // Sub-route foot note matching model kind ("local" | "cloud")
  ctx.fillStyle = isFailed ? RED_PEN : isVerified || isRestored ? GREEN_TEXT : PENCIL_GREY;
  ctx.font = '600 24px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText(spec.route, 36, 314);

  // Verified/Restored green chisel highlight + tick stamp (redundant color + shape cue)
  if (isVerified || isRestored) {
    drawChiselHighlighter2D(ctx, w - 128, w - 32, 294, 42, GREEN_HL, 0.56);
    ctx.save();
    ctx.strokeStyle = GREEN_TEXT;
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(w - 110, 294);
    ctx.lineTo(w - 86, 320);
    ctx.lineTo(w - 42, 266);
    ctx.stroke();
    ctx.restore();
  }

  // Pinned pushpin ink mark if pinned
  if (isPinned) {
    ctx.save();
    ctx.fillStyle = INK_BLACK;
    ctx.beginPath();
    ctx.arc(w - 54, 54, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PAPER_CREAM;
    ctx.beginPath();
    ctx.arc(w - 58, 50, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Failed cracks + red ink bleed
  if (isFailed) {
    ctx.save();
    ctx.fillStyle = "rgba(185, 28, 46, 0.22)";
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.42, 108, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = RED_PEN;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(w * 0.56, 32);
    ctx.lineTo(w * 0.65, 118);
    ctx.lineTo(w * 0.61, 210);
    ctx.lineTo(w * 0.74, 332);
    ctx.moveTo(w * 0.65, 118);
    ctx.lineTo(w * 0.88, 174);
    ctx.stroke();

    // Red strike through label
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(28, 178);
    ctx.lineTo(w - 38, 170);
    ctx.stroke();
    ctx.restore();
  }

  return makeCrispTex(canvas);
}

/**
 * Side-wall paper-craft CanvasTexture (256x128) with fold score & corrugated edges.
 */
export function buildBlockSideTexture(skin: BlockStateSkin): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const bg =
    skin === "verified" || skin === "restored"
      ? GREEN_WASH
      : skin === "failed"
      ? SEMANTIC_TOKENS.red.wash
      : skin === "running"
      ? COBALT_WASH
      : PAPER_KRAFT;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Horizontal cardboard flute / fold center line
  ctx.strokeStyle =
    skin === "verified" || skin === "restored"
      ? "rgba(19, 102, 63, 0.28)"
      : skin === "running"
      ? "rgba(30, 63, 216, 0.25)"
      : "rgba(20, 17, 15, 0.24)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.5);
  ctx.lineTo(w, h * 0.5);
  ctx.stroke();

  // Subtle diagonal ballpoint shadow hatch
  ctx.strokeStyle =
    skin === "verified" || skin === "restored"
      ? "rgba(19, 102, 63, 0.14)"
      : "rgba(20, 17, 15, 0.12)";
  ctx.lineWidth = 2;
  for (let x = -h; x < w + h; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + h * 0.6, 0);
    ctx.stroke();
  }

  ctx.strokeStyle =
    skin === "failed"
      ? RED_PEN
      : skin === "verified" || skin === "restored"
      ? GREEN_TEXT
      : skin === "running"
      ? COBALT_INK
      : INK_BLACK;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);
  return makeCrispTex(canvas);
}

/** Small masking-tape badge texture for "local" or "cloud" (violet highlight in Shot 04 only). */
export function buildTapeBadgeTexture(
  route: ModelRouteKind,
  violetHighlight = false
): THREE.CanvasTexture {
  const w = 256;
  const h = 96;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  const useViolet = route === "cloud" && violetHighlight;
  ctx.fillStyle = route === "local" ? "#E8DFC8" : useViolet ? SEMANTIC_TOKENS.violet.wash : PAPER_CREAM;
  ctx.fillRect(0, 0, w, h);
  if (useViolet) {
    drawChiselHighlighter2D(ctx, 28, w - 28, h / 2, 46, VIOLET_HL, 0.58);
  }
  ctx.strokeStyle = useViolet ? VIOLET_INK : INK_BLACK;
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  ctx.fillStyle = useViolet ? SEMANTIC_TOKENS.violet.textSafe : INK_BLACK;
  ctx.font = '700 42px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(route, w / 2, h / 2 + 2);
  return makeCrispTex(canvas);
}

/** Manila luggage tag texture for SNAP 01 / SNAP 02 / SNAP 03 (amber chisel highlighter). */
export function buildLuggageTagTexture(
  label: "SNAP 01" | "SNAP 02" | "SNAP 03"
): THREE.CanvasTexture {
  const w = 280;
  const h = 140;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = PAPER_KRAFT;
  ctx.fillRect(0, 0, w, h);

  // Baked multiply amber highlighter swash behind SNAP label
  drawChiselHighlighter2D(ctx, 52, w - 18, h / 2, 54, AMBER_HL, 0.62);

  ctx.strokeStyle = AMBER_TEXT;
  ctx.lineWidth = 4.5;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Eyelet punch hole on left
  ctx.fillStyle = AMBER_HL;
  ctx.beginPath();
  ctx.arc(34, h / 2, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PAPER_CREAM;
  ctx.beginPath();
  ctx.arc(34, h / 2, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = INK_BLACK;
  ctx.font = '700 40px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textBaseline = "middle";
  ctx.fillText(label, 62, h / 2 + 2);
  return makeCrispTex(canvas);
}

/**
 * FILE TILE CanvasTexture (768x480) for `src/calc.py`.
 * Zero fabricated broken code: displays real `def add(a, b): / return a + b`.
 * At failure, line 2 receives a jagged red pen strikethrough + `SyntaxError line 2`.
 */
export function buildFileTileTexture(opts: {
  editProgress: number;
  failed: boolean;
  restored: boolean;
}): THREE.CanvasTexture {
  const w = 768;
  const h = 480;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  drawPaperBase(ctx, w, h, opts.failed ? "#F7ECEE" : PAPER_CREAM, true);

  // Outer card frame + corner fold crease
  ctx.strokeStyle = opts.failed ? RED_PEN : INK_BLACK;
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  // File header bar
  ctx.fillStyle = PAPER_KRAFT;
  ctx.fillRect(8, 8, w - 16, 74);
  ctx.strokeStyle = "rgba(21,27,40,0.28)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(8, 82);
  ctx.lineTo(w - 8, 82);
  ctx.stroke();

  ctx.fillStyle = INK_BLACK;
  ctx.font = '700 32px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textBaseline = "middle";
  ctx.fillText(FILE_TILE_DATA.filename, 30, 46);

  if (opts.restored) {
    ctx.save();
    ctx.fillStyle = GREEN_WASH;
    ctx.fillRect(w - 248, 16, 224, 52);
    ctx.strokeStyle = GREEN_INK;
    ctx.lineWidth = 4;
    ctx.strokeRect(w - 248, 16, 224, 52);
    ctx.fillStyle = GREEN_TEXT;
    ctx.font = '800 32px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillText("RESTORED", w - 216, 44);
    ctx.restore();
  }

  // Code gutter numbers + real lines from CONCEPT.md
  ctx.font = '700 42px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textBaseline = "alphabetic";

  const y1 = 180;
  const y2 = 264;
  ctx.fillStyle = PENCIL_GREY;
  ctx.fillText("1", 32, y1);
  ctx.fillText("2", 32, y2);

  // Line 1 (inked across editProgress 0..0.5)
  const p1 = Math.min(1, Math.max(0, opts.editProgress * 2));
  ctx.fillStyle = INK_BLACK;
  ctx.fillText(FILE_TILE_DATA.lines[0], 84, y1);
  if (p1 > 0.02 && !opts.failed) {
    ctx.strokeStyle = "rgba(21, 27, 40, 0.35)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(84, y1 + 12);
    ctx.lineTo(84 + 300 * p1, y1 + 12);
    ctx.stroke();
  }

  // Line 2 (inked across editProgress 0.5..1.0; struck in red when failed; green chisel highlighted when restored)
  const p2 = Math.min(1, Math.max(0, (opts.editProgress - 0.35) / 0.65));
  if (opts.restored && !opts.failed) {
    drawChiselHighlighter2D(ctx, 78, 496, y2 - 12, 38, GREEN_HL, 0.56);
  }
  ctx.fillStyle = opts.failed ? RED_PEN : p2 > 0.05 || opts.restored ? INK_BLACK : PENCIL_GREY;
  ctx.fillText(FILE_TILE_DATA.lines[1], 84, y2);

  if (opts.failed) {
    ctx.save();
    ctx.strokeStyle = RED_PEN;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    // Jagged pen strike-through across line 2 (no fabricated syntax written)
    ctx.beginPath();
    ctx.moveTo(76, y2 - 14);
    ctx.lineTo(186, y2 - 22);
    ctx.lineTo(298, y2 - 6);
    ctx.lineTo(426, y2 - 20);
    ctx.lineTo(524, y2 - 10);
    ctx.stroke();

    ctx.fillStyle = RED_PEN;
    ctx.font = '800 34px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillText(FILE_TILE_DATA.failAnnotation, 84, 356);
    ctx.restore();
  } else if (opts.restored) {
    drawChiselHighlighter2D(ctx, 640, 728, 328, 40, GREEN_HL, 0.55);
    ctx.save();
    ctx.strokeStyle = GREEN_TEXT;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(648, 328);
    ctx.lineTo(672, 354);
    ctx.lineTo(718, 296);
    ctx.stroke();
    ctx.restore();
  }

  return makeCrispTex(canvas);
}

/** Front nameplate for `backups/harness_ts/` drawer (cobalt APEX infrastructure). */
export function buildDrawerFaceTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 192;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = PAPER_KRAFT;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = COBALT_INK;
  ctx.lineWidth = 5.5;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Tinted cobalt wash label slip taped to front of drawer
  ctx.fillStyle = COBALT_WASH;
  ctx.fillRect(42, 36, w - 84, 118);
  ctx.strokeStyle = COBALT_INK;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(42, 36, w - 84, 118);
  drawTapeStrip(ctx, 56, 44, 48, 18, -0.45);
  drawTapeStrip(ctx, w - 56, 146, 48, 18, -0.45);

  ctx.fillStyle = INK_BLACK;
  ctx.font = '700 34px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(DRAWER_DATA.label, w / 2, h / 2 + 2);
  return makeCrispTex(canvas);
}

/** Manila folder tab texture (`01`..`04`) with amber highlighter on active CKPT tab. */
export function buildDrawerTabTex(
  tab: (typeof DRAWER_DATA.tabs)[number],
  highlighted: boolean
): THREE.CanvasTexture {
  const w = 128;
  const h = 96;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = highlighted ? PAPER_CREAM : PAPER_KRAFT;
  ctx.fillRect(0, 0, w, h);
  if (highlighted) {
    drawChiselHighlighter2D(ctx, 10, w - 10, h / 2, 58, AMBER_HL, 0.7);
  }
  ctx.strokeStyle = highlighted ? AMBER_TEXT : COBALT_INK;
  ctx.lineWidth = 4.5;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  ctx.fillStyle = INK_BLACK;
  ctx.font = '700 44px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tab, w / 2, h / 2 + 2);
  return makeCrispTex(canvas);
}

/** Verify Gate top arch banner texture (`VERIFY`) or stamp plate (`REJECTED`) or station (`SNAPSHOT`/`RUN`/`RESTORE`). */
export function buildGateSignTexture(
  text: string,
  variant: "arch" | "rejected" | "station"
): THREE.CanvasTexture {
  const w = 384;
  const h = 112;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  if (variant === "rejected") {
    ctx.fillStyle = SEMANTIC_TOKENS.red.wash;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = RED_PEN;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = RED_PEN;
    ctx.font = '800 54px "IBM Plex Mono", ui-monospace, monospace';
  } else {
    const isCopyArc = text.includes("copy2");
    ctx.fillStyle = isCopyArc ? PAPER_CREAM : COBALT_WASH;
    ctx.fillRect(0, 0, w, h);
    if (isCopyArc) {
      drawChiselHighlighter2D(ctx, 26, w - 26, h / 2, 46, AMBER_HL, 0.58);
    }
    ctx.strokeStyle = isCopyArc ? AMBER_TEXT : COBALT_INK;
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = INK_BLACK;
    ctx.font =
      text.length > 9
        ? '700 32px "IBM Plex Mono", ui-monospace, monospace'
        : '700 44px "IBM Plex Mono", ui-monospace, monospace';
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h / 2 + 2);
  return makeCrispTex(canvas);
}

export function buildExternalSlipTex(): THREE.CanvasTexture {
  const w = 448;
  const h = 216;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  drawPaperBase(ctx, w, h, "#EBE5D5", false);
  ctx.strokeStyle = PENCIL_GREY;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  // Envelope flap diagonals
  ctx.strokeStyle = "rgba(82,87,96,0.32)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(6, 6);
  ctx.lineTo(w / 2, 72);
  ctx.lineTo(w - 6, 6);
  ctx.stroke();

  ctx.fillStyle = INK_BLACK;
  ctx.font = '700 28px "IBM Plex Mono", ui-monospace, monospace';
  ctx.fillText(EXTERNAL_SLIP_DATA.title, 28, 114);

  // NOT SNAPSHOTTED stamp box
  ctx.save();
  ctx.translate(224, 162);
  ctx.rotate(-0.04);
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = 3.5;
  ctx.strokeRect(-146, -24, 292, 48);
  ctx.fillStyle = INK_BLACK;
  ctx.font = '700 26px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(EXTERNAL_SLIP_DATA.stamp, 0, 1);
  ctx.restore();

  return makeCrispTex(canvas);
}

/** Corner slip pinned to floating tracing paper PLAN SHEET: "disk untouched". */
export function buildPlanNoteTexture(): THREE.CanvasTexture {
  const w = 384;
  const h = 112;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = PAPER_CREAM;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  drawTapeStrip(ctx, 42, 14, 46, 16, -0.35);

  ctx.fillStyle = INK_BLACK;
  ctx.font = '700 36px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("disk untouched", w / 2, h / 2 + 4);
  return makeCrispTex(canvas);
}

/** Crisp pen-lettered callout flag for Shot 02 Anatomy Beat (<=4 labels). */
export function buildAnatomyFlagTexture(text: string): THREE.CanvasTexture {
  const w = 320;
  const h = 88;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = PAPER_CREAM;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = INK_BLACK;
  ctx.font = '700 34px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h / 2 + 2);
  return makeCrispTex(canvas);
}

/** Shared helper for matte paper mesh materials with zero specular gloss. */
export function makeMattePaperMaterial(
  map: THREE.Texture | null,
  options?: { color?: string; opacity?: number; transparent?: boolean; wireframe?: boolean }
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: map ?? undefined,
    color: new THREE.Color(options?.color ?? "#FFFFFF"),
    transparent: options?.transparent ?? false,
    opacity: options?.opacity ?? 1.0,
    wireframe: options?.wireframe ?? false,
    toneMapped: false,
  });
}

/** Pen-lettered "AI agent" callout tag pointing to the free-writing pen in Shots 01 & 02. */
export function buildAgentPenTagTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 84;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = PAPER_CREAM;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = INK_BLACK;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Corner ink accent bar
  ctx.fillStyle = INK_BLACK;
  ctx.fillRect(14, 16, 8, h - 32);

  ctx.fillStyle = INK_BLACK;
  ctx.font = '700 34px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("AI agent", w / 2 + 4, h / 2 + 2);
  return makeCrispTex(canvas);
}

/** Cobalt rig nameplate ("APEX") or rig tag ("harness") / verb tag ("plan", "snapshot", "verify", "restore"). */
export function buildCobaltHarnessTagTexture(
  label: string,
  variant: "plate" | "tag" | "verb" = "tag"
): THREE.CanvasTexture {
  const w = variant === "plate" ? 280 : variant === "verb" ? 220 : 256;
  const h = variant === "verb" ? 72 : 84;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = variant === "plate" ? COBALT_INK : COBALT_WASH;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = COBALT_INK;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = variant === "plate" ? PAPER_CREAM : COBALT_INK;
  ctx.font =
    variant === "plate"
      ? '700 40px "IBM Plex Mono", ui-monospace, monospace'
      : variant === "verb"
        ? '700 32px "IBM Plex Mono", ui-monospace, monospace'
        : '700 34px "IBM Plex Mono", ui-monospace, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, w / 2, h / 2 + 2);
  return makeCrispTex(canvas);
}

export { GATE_DATA };
