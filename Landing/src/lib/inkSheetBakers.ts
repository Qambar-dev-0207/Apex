import { EvidenceItem } from "./evidence";
import {
  CONTACT_CREDIT,
  CONTACT_LABEL,
  CONTACT_MARK,
  CONTACT_PHONE,
  CONTACT_STAMP,
  getContactRows,
} from "./contact";
import { QrMatrixResult } from "./qrMatrix";
import {
  REWIND_API_SLIP_STAMP,
  REWIND_API_SLIP_TITLE,
  REWIND_ARC_LABEL,
  REWIND_NODE_LABELS,
  REWIND_SCRAP_TEXT,
  REWIND_TARGET_TAB,
} from "./rewind";
import { PEN_DISPLAY_FAMILY, PEN_PRINT_FAMILY, STAMP_FAMILY, ensureInkFontsLoaded } from "./inkFonts";
import {
  BakedSheetResult,
  bakeInkSheetRg8,
  drawFigureLoop,
  drawInkCalloutBox,
  drawJitteredTextRun,
  drawSheetChiselHighlighter,
  drawWavyUnderline,
  drawWrappedJitteredText,
  paletteToCss,
} from "./inkPipeline";
import { SEMANTIC_TOKENS } from "./tokens";
import { MARGIN_X, PAGE_H, PAGE_W, RULE_PITCH, RectBox, ruleBaselineY } from "./sheetTemplate";

export const CONTACT_TAPED_LABEL_PX = { x: 222, y: 46, w: 148, h: 46 } as const;
export const CONTACT_ROW_BASELINES_PX = [260, 316, 372, 428] as const;

export const EVIDENCE_SAFE_ZONES: RectBox[] = [
  { x: 760, y: 92, w: 210, h: 74 },
  { x: 124, y: 526, w: 460, h: 120 },
  { x: 750, y: 500, w: 120, h: 90 },
];

export const CONTACT_SAFE_ZONES: RectBox[] = [
  { x: 486, y: 522, w: 196, h: 128 },
  { x: 58, y: 466, w: 240, h: 74 },
];

function drawPunchHoles(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  protectedRects: RectBox[]
): void {
  ctx.save();
  ctx.strokeStyle = paletteToCss("ink");
  ctx.lineWidth = 2.2;
  for (const hy of [118, 344, 570]) {
    ctx.beginPath();
    ctx.arc(48, hy, 15, 0, Math.PI * 2);
    ctx.stroke();
    protectedRects.push({ x: 30, y: hy - 18, w: 36, h: 36 });
  }
  ctx.restore();
}

function drawCheckmark(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  protectedRects: RectBox[]
): void {
  ctx.save();
  ctx.strokeStyle = paletteToCss("green");
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(x, y + 24);
  ctx.lineTo(x + 22, y + 48);
  ctx.lineTo(x + 68, y - 8);
  ctx.stroke();
  ctx.restore();
  protectedRects.push({ x: x - 6, y: y - 14, w: 80, h: 68 });
}

function drawHandAsterisk(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  cx: number,
  cy: number,
  protectedRects: RectBox[]
): void {
  ctx.save();
  ctx.strokeStyle = paletteToCss("amber");
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  for (const ang of [0, Math.PI / 3, (2 * Math.PI) / 3]) {
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(ang) * 8, cy - Math.sin(ang) * 8);
    ctx.lineTo(cx + Math.cos(ang) * 8, cy + Math.sin(ang) * 8);
    ctx.stroke();
  }
  ctx.restore();
  protectedRects.push({ x: cx - 10, y: cy - 10, w: 20, h: 20 });
}

/**
 * Shot 07 Lab Notebook Evidence Sheet Baker (EVAL 01..05).
 * - Rule-snapped baselines (RULE_FIRST_Y=148, RULE_PITCH=56)
 * - PEN DISPLAY (Caveat Brush) titles/figures/labels; PEN PRINT (Patrick Hand) docs & detail lines
 * - Zero header rectangle frame; figure-only hand loop with margin + overshoot
 */
export async function bakeEvidenceSheetInk(
  item: EvidenceItem,
  options?: { drawPenMarks?: boolean }
): Promise<BakedSheetResult> {
  await ensureInkFontsLoaded();

  return bakeInkSheetRg8({
    seedId: `evidence-${item.id}`,
    dstW: PAGE_W,
    dstH: PAGE_H,
    drawPass: (ctx, protectedRects, hlCtx) => {
      drawPunchHoles(ctx, protectedRects);

      // Header strip inside top exposed edge (cobalt APEX attribution)
      const headerY = 68;
      drawJitteredTextRun(
        ctx,
        item.sheetCode,
        122,
        headerY,
        {
          fontFamily: PEN_DISPLAY_FAMILY,
          fontSize: 34,
          seedKey: `${item.id}:code`,
          palette: "cobalt",
          unevenCaps: true,
          poolingBlobs: true,
        },
        protectedRects
      );

      drawJitteredTextRun(
        ctx,
        item.sourceDoc,
        PAGE_W - 44,
        headerY,
        {
          fontFamily: PEN_PRINT_FAMILY,
          fontSize: 27,
          seedKey: `${item.id}:src`,
          palette: "cobalt",
          textAlign: "right",
          halfAmplitude: true,
        },
        protectedRects
      );

      // Rule 1 (y = 204): Big PEN DISPLAY figure + cleanly spaced label (~2.2x ratio)
      const figY = ruleBaselineY(1);
      const figRect = drawJitteredTextRun(
        ctx,
        item.figure,
        124,
        figY,
        {
          fontFamily: PEN_DISPLAY_FAMILY,
          fontSize: 74,
          seedKey: `${item.id}:fig`,
          halfAmplitude: true,
          poolingBlobs: true,
        },
        protectedRects
      );

      if (options?.drawPenMarks) {
        drawFigureLoop(ctx, figRect, `${item.id}:fig`, protectedRects, "green");
      }

      // Label starts WELL clear of the figure loop's right outer margin (+56px beyond figure bbox)
      const labelX = figRect.x + figRect.w + 56;
      drawJitteredTextRun(
        ctx,
        item.label,
        labelX,
        figY,
        {
          fontFamily: PEN_DISPLAY_FAMILY,
          fontSize: 34,
          seedKey: `${item.id}:label`,
          unevenCaps: true,
        },
        protectedRects
      );

      // Rule 2 (y = 260): Micro-label in uneven hand-lettered caps (never mono)
      drawJitteredTextRun(
        ctx,
        "METHOD / SAMPLE COUNT / CAVEAT",
        124,
        ruleBaselineY(2),
        {
          fontFamily: PEN_DISPLAY_FAMILY,
          fontSize: 26,
          seedKey: `${item.id}:micro`,
          unevenCaps: true,
        },
        protectedRects
      );

      // Rules 3..5 (y = 316, 372, 428): Detail + Caveats in legible PEN PRINT (>= 14px equiv on 1440px viewport)
      drawHandAsterisk(ctx, MARGIN_X + 14, ruleBaselineY(3) - 10, protectedRects);

      const { lastBaselineY } = drawWrappedJitteredText(
        ctx,
        item.detail,
        126,
        ruleBaselineY(3),
        PAGE_W - 180,
        RULE_PITCH,
        {
          fontFamily: PEN_PRINT_FAMILY,
          fontSize: 34,
          seedKey: `${item.id}:detail`,
          halfAmplitude: true,
          poolingBlobs: true,
        },
        protectedRects
      );

      // Pen-mark callout box around sample count token
      const countMatch = item.detail.match(/\bn=\d+\b|\b47 self-authored\b|\b5-task\b|\b250 warm\b/);
      if (countMatch && countMatch.index !== undefined) {
        ctx.save();
        ctx.font = `400 34px "${PEN_PRINT_FAMILY}", sans-serif`;
        const before = item.detail.slice(0, countMatch.index);
        // Estimate horizontal token box on line 1 (all 5 sample counts occur in first ~36 chars / line 1)
        const preW = ctx.measureText(before).width;
        const tokW = ctx.measureText(countMatch[0]).width;
        ctx.restore();
        if (preW + tokW < PAGE_W - 190) {
          drawInkCalloutBox(
            ctx,
            { x: 126 + preW - 2, y: ruleBaselineY(3) - 27, w: tokW + 4, h: 34 },
            `${item.id}:countbox`,
            protectedRects,
            "amber"
          );
        }
      }

      // Honest caveat highlight: static chisel amber highlighter band + amber wavy underline + green verified checkmark
      if (hlCtx) {
        drawSheetChiselHighlighter(
          hlCtx,
          122,
          PAGE_W - 188,
          lastBaselineY - 10,
          30,
          `${item.id}:caveat-hl`,
          SEMANTIC_TOKENS.amber.highlighter,
          0.62
        );
      }

      const underlineY = Math.min(PAGE_H - 74, lastBaselineY + 11);
      if (options?.drawPenMarks) {
        drawWavyUnderline(
          ctx,
          126,
          PAGE_W - 190,
          underlineY,
          `${item.id}:caveat`,
          true,
          protectedRects,
          "amber"
        );
        drawCheckmark(ctx, PAGE_W - 134, PAGE_H - 96, protectedRects);
      }

      return {
        safeZones: EVIDENCE_SAFE_ZONES,
        underlineTail: options?.drawPenMarks ? { x: PAGE_W - 188, y: underlineY } : undefined,
        smudgeTail: options?.drawPenMarks
          ? { x: figRect.x + figRect.w + 18, y: figY - 4 }
          : undefined,
      };
    },
  });
}

/**
 * Shot 08 Contact / Colophon Letterhead Sheet Baker:
 * - Zero stray inner borders; taped cream paper label for "CONTACT"
 * - APEX display wordmark with slight double-strike + rough bleed
 * - PEN PRINT for byline & link rows (baked squiggle underline; DOM <a> is color:transparent!)
 * - Special Elite rubber stamp; exact crisp module geometry for QR slip
 */
export async function bakeContactSheetInk(qr: QrMatrixResult): Promise<BakedSheetResult> {
  await ensureInkFontsLoaded();

  const slipX = 706;
  const slipY = 236;
  const slipW = 264;
  const slipH = 312;
  const modSize = 6;
  const quiet = 4 * modSize; // 24px strict quiet zone
  const qrBoxSize = qr.size * modSize + quiet * 2; // 222px
  const qrOriginX = slipX + Math.round((slipW - qrBoxSize) / 2);
  const qrOriginY = slipY + 18;
  const qrProtectedRect: RectBox = {
    x: qrOriginX - 4,
    y: qrOriginY - 4,
    w: qrBoxSize + 8,
    h: qrBoxSize + 8,
  };

  return bakeInkSheetRg8({
    seedId: "contact-letterhead",
    dstW: PAGE_W,
    dstH: PAGE_H,
    qrProtectedRect,
    drawPass: (ctx, protectedRects) => {
      // 1. APEX Display Mark (rough edge + slight double-strike offset via pipeline)
      const markRect = drawJitteredTextRun(
        ctx,
        CONTACT_MARK,
        58,
        ruleBaselineY(-1),
        {
          fontFamily: PEN_DISPLAY_FAMILY,
          fontSize: 64,
          seedKey: "contact:mark",
          doubleStrike: true,
          poolingBlobs: true,
        },
        protectedRects
      );

      // Taped Cobalt-Lettered Paper Label for CONTACT
      drawJitteredTextRun(
        ctx,
        CONTACT_LABEL,
        CONTACT_TAPED_LABEL_PX.x + CONTACT_TAPED_LABEL_PX.w * 0.5,
        CONTACT_TAPED_LABEL_PX.y + 32,
        {
          fontFamily: PEN_DISPLAY_FAMILY,
          fontSize: 30,
          seedKey: "contact:labeltag",
          palette: "cobalt",
          textAlign: "center",
          unevenCaps: true,
        },
        protectedRects
      );

      // 2. Author Byline snapped directly onto Rule 0 (y = 148) in PEN PRINT
      drawJitteredTextRun(
        ctx,
        CONTACT_CREDIT,
        58,
        ruleBaselineY(0),
        {
          fontFamily: PEN_PRINT_FAMILY,
          fontSize: 32,
          seedKey: "contact:credit",
          poolingBlobs: true,
        },
        protectedRects
      );

      // 3. Contact Rows snapped onto Rules 2..5 (y = 260, 316, 372, 428)
      const rows = getContactRows(true);
      rows.forEach((row, idx) => {
        const baselineY = CONTACT_ROW_BASELINES_PX[idx] ?? ruleBaselineY(2 + idx);
        // Label in uneven hand-lettered caps (cobalt harness accent)
        drawJitteredTextRun(
          ctx,
          row.label,
          58,
          baselineY,
          {
            fontFamily: PEN_DISPLAY_FAMILY,
            fontSize: 27,
            seedKey: `contact:lbl:${row.id}`,
            palette: "cobalt",
            unevenCaps: true,
          },
          protectedRects
        );

        // Value in legible dark PEN PRINT (compact jitter so URLs & email OCR >= 90%)
        const valRect = drawJitteredTextRun(
          ctx,
          row.displayValue,
          204,
          baselineY,
          {
            fontFamily: PEN_PRINT_FAMILY,
            fontSize: 33,
            seedKey: `contact:val:${row.id}`,
            palette: "ink",
            halfAmplitude: true,
            poolingBlobs: true,
          },
          protectedRects
        );

        // Cobalt hand-drawn squiggle underline beneath each clickable link
        drawWavyUnderline(
          ctx,
          valRect.x,
          Math.min(648, valRect.x + valRect.w),
          baselineY + 12,
          `contact:ul:${row.id}`,
          true,
          protectedRects,
          "cobalt"
        );
      });

      if (CONTACT_PHONE) {
        drawJitteredTextRun(
          ctx,
          CONTACT_PHONE,
          204,
          ruleBaselineY(6),
          { fontFamily: PEN_PRINT_FAMILY, fontSize: 30, seedKey: "contact:phone", halfAmplitude: true },
          protectedRects
        );
      }

      // 4. Rotated Rubber Stamp (Special Elite exception)
      ctx.save();
      ctx.translate(822, 108);
      ctx.rotate(-0.08);
      ctx.strokeStyle = paletteToCss("ink");
      ctx.lineWidth = 3;
      ctx.strokeRect(-156, -40, 312, 80);
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 3]);
      ctx.strokeRect(-149, -33, 298, 66);
      ctx.setLineDash([]);

      ctx.fillStyle = paletteToCss("ink");
      ctx.font = `400 18px "${STAMP_FAMILY}", monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const parts = CONTACT_STAMP.split(" // ");
      ctx.fillText(parts[0] ?? CONTACT_STAMP, 0, -10);
      ctx.fillText(parts.slice(1).join(" // "), 0, 14);
      ctx.restore();
      protectedRects.push({ x: 654, y: 56, w: 332, h: 106 });

      // 5. Crisp Geometric QR Slip (exempt from bleed blur via qrProtectedRect!)
      ctx.save();
      ctx.strokeStyle = paletteToCss("ink");
      ctx.lineWidth = 2.6;
      ctx.strokeRect(slipX, slipY, slipW, slipH);
      for (let r = 0; r < qr.size; r++) {
        for (let c = 0; c < qr.size; c++) {
          if (qr.modules[r * qr.size + c]) {
            ctx.fillStyle = paletteToCss("ink");
            ctx.fillRect(
              qrOriginX + quiet + c * modSize,
              qrOriginY + quiet + r * modSize,
              modSize,
              modSize
            );
          }
        }
      }
      ctx.restore();
      protectedRects.push({ x: slipX - 6, y: slipY - 6, w: slipW + 12, h: slipH + 12 });

      // QR caption in PEN DISPLAY / PEN PRINT (cobalt attribution)
      drawJitteredTextRun(
        ctx,
        "SCAN SOURCE REPO",
        slipX + slipW * 0.5,
        slipY + qrBoxSize + 40,
        {
          fontFamily: PEN_DISPLAY_FAMILY,
          fontSize: 24,
          seedKey: "contact:qrtitle",
          palette: "cobalt",
          textAlign: "center",
          unevenCaps: true,
        },
        protectedRects
      );
      drawJitteredTextRun(
        ctx,
        "Qambar-dev-0207/Apex",
        slipX + slipW * 0.5,
        slipY + qrBoxSize + 68,
        {
          fontFamily: PEN_PRINT_FAMILY,
          fontSize: 23,
          seedKey: "contact:qrsub",
          textAlign: "center",
          halfAmplitude: true,
        },
        protectedRects
      );

      // 6. Handwritten Signature on Rule 8 (y = 596) + pen flourish
      const sigY = ruleBaselineY(8);
      drawJitteredTextRun(
        ctx,
        "Qambar",
        64,
        sigY,
        {
          fontFamily: PEN_DISPLAY_FAMILY,
          fontSize: 48,
          seedKey: "contact:sig",
          poolingBlobs: true,
        },
        protectedRects
      );
      drawWavyUnderline(ctx, 62, 344, sigY + 10, "contact:sigflourish", false, protectedRects);

      return {
        safeZones: CONTACT_SAFE_ZONES,
        underlineTail: { x: 350, y: sigY + 10 },
        smudgeTail: { x: markRect.x + markRect.w + 16, y: ruleBaselineY(-1) - 6 },
      };
    },
  });
}

/** Shot 06 Torn-Edit Paper Scrap Baker (PEN DISPLAY red heading + PEN PRINT code/SyntaxError) */
export async function bakeTornScrapInkSheet(scrapId = 0): Promise<BakedSheetResult> {
  await ensureInkFontsLoaded();
  const W = 512;
  const H = 256;
  const lines = REWIND_SCRAP_TEXT.split("\n");

  return bakeInkSheetRg8({
    seedId: `shot06-scrap-${scrapId}`,
    dstW: W,
    dstH: H,
    drawPass: (ctx, protectedRects) => {
      drawJitteredTextRun(
        ctx,
        "TORN EDIT",
        24,
        58,
        {
          fontFamily: PEN_DISPLAY_FAMILY,
          fontSize: 38,
          seedKey: `scrap:${scrapId}:hdr`,
          palette: "red",
          unevenCaps: true,
          poolingBlobs: true,
        },
        protectedRects
      );
      drawJitteredTextRun(
        ctx,
        lines[0] ?? "src/calc.py",
        24,
        128,
        {
          fontFamily: PEN_PRINT_FAMILY,
          fontSize: 36,
          seedKey: `scrap:${scrapId}:l0`,
          palette: "ink",
          halfAmplitude: true,
        },
        protectedRects
      );
      drawJitteredTextRun(
        ctx,
        lines[1] ?? "SyntaxError line 2",
        24,
        196,
        {
          fontFamily: PEN_PRINT_FAMILY,
          fontSize: 36,
          seedKey: `scrap:${scrapId}:l1`,
          palette: "red",
          halfAmplitude: true,
        },
        protectedRects
      );
      return {
        safeZones: [{ x: 350, y: 18, w: 140, h: 90 }],
      };
    },
  });
}

/** Shot 06 Restored Clean SNAP 03 Sheet Baker */
export async function bakeCleanSnap03InkSheet(): Promise<BakedSheetResult> {
  await ensureInkFontsLoaded();

  return bakeInkSheetRg8({
    seedId: "shot06-snap03",
    dstW: PAGE_W,
    dstH: PAGE_H,
    drawPass: (ctx, protectedRects) => {
      drawJitteredTextRun(
        ctx,
        "RESTORED COPY // SNAP 03",
        52,
        ruleBaselineY(-1),
        {
          fontFamily: PEN_DISPLAY_FAMILY,
          fontSize: 32,
          seedKey: "snap03:hdr",
          palette: "green",
          unevenCaps: true,
        },
        protectedRects
      );

      // Stamp CKPT 03 CLEAN in green Special Elite
      ctx.save();
      ctx.translate(856, 62);
      ctx.rotate(-0.04);
      ctx.strokeStyle = paletteToCss("green");
      ctx.lineWidth = 2.8;
      ctx.strokeRect(-116, -24, 232, 48);
      ctx.font = `400 22px "${STAMP_FAMILY}", monospace`;
      ctx.fillStyle = paletteToCss("green");
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`CKPT ${REWIND_TARGET_TAB} CLEAN`, 0, 1);
      ctx.restore();
      protectedRects.push({ x: 730, y: 30, w: 252, h: 66 });

      // Task graph spine + node footprints (cobalt APEX graph)
      ctx.save();
      ctx.strokeStyle = paletteToCss("cobalt");
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(160, 344);
      ctx.lineTo(864, 344);
      ctx.stroke();

      const xs = [160, 336, 512, 688, 864];
      REWIND_NODE_LABELS.forEach((lbl, i) => {
        ctx.strokeStyle = i <= 3 ? paletteToCss("green") : paletteToCss("ink");
        ctx.lineWidth = 2.8;
        ctx.strokeRect(xs[i] - 58, 294, 116, 100);
        protectedRects.push({ x: xs[i] - 60, y: 292, w: 120, h: 104 });

        drawJitteredTextRun(
          ctx,
          lbl,
          xs[i],
          ruleBaselineY(5) + 12,
          {
            fontFamily: PEN_PRINT_FAMILY,
            fontSize: 24,
            seedKey: `snap03:n${i}`,
            textAlign: "center",
            halfAmplitude: true,
          },
          protectedRects
        );
      });
      ctx.restore();

      drawJitteredTextRun(
        ctx,
        "src/calc.py : def add(a, b): return a + b",
        52,
        ruleBaselineY(8),
        { fontFamily: PEN_PRINT_FAMILY, fontSize: 30, seedKey: "snap03:foot", halfAmplitude: true },
        protectedRects
      );

      return { safeZones: [{ x: 60, y: 480, w: 220, h: 80 }] };
    },
  });
}

/** Shot 06 External API Call Desk Slip Baker (Special Elite stamp + Patrick Hand label) */
export async function bakeExternalApiInkSheet(): Promise<BakedSheetResult> {
  await ensureInkFontsLoaded();
  return bakeInkSheetRg8({
    seedId: "shot06-api-slip",
    dstW: 512,
    dstH: 256,
    drawPass: (ctx, protectedRects) => {
      drawJitteredTextRun(
        ctx,
        REWIND_API_SLIP_TITLE,
        28,
        66,
        { fontFamily: PEN_PRINT_FAMILY, fontSize: 34, seedKey: "api:title" },
        protectedRects
      );
      ctx.save();
      ctx.translate(256, 164);
      ctx.rotate(-0.045);
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = 3.2;
      ctx.strokeRect(-190, -34, 380, 68);
      ctx.font = `400 28px "${STAMP_FAMILY}", monospace`;
      ctx.fillStyle = "#000000";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(REWIND_API_SLIP_STAMP, 0, 1);
      ctx.restore();
      protectedRects.push({ x: 60, y: 120, w: 392, h: 88 });
      return { safeZones: [] };
    },
  });
}

/** Shot 06 Stack Index Tab Ink Baker ("01".."04") */
export async function bakeTabInkSheet(label: string, ringed: boolean): Promise<BakedSheetResult> {
  await ensureInkFontsLoaded();
  return bakeInkSheetRg8({
    seedId: `shot06-tab-${label}`,
    dstW: 128,
    dstH: 96,
    drawPass: (ctx, protectedRects) => {
      const r = drawJitteredTextRun(
        ctx,
        label,
        64,
        62,
        {
          fontFamily: PEN_DISPLAY_FAMILY,
          fontSize: 42,
          seedKey: `tab:${label}`,
          palette: ringed ? "amber" : "ink",
          textAlign: "center",
          halfAmplitude: true,
        },
        protectedRects
      );
      if (ringed) {
        drawFigureLoop(ctx, r, `tab-ring:${label}`, protectedRects, "amber");
      }
      return { safeZones: [] };
    },
  });
}

/** Shot 06 shutil.copy2() Floating Slip Baker */
export async function bakeArcBadgeInkSheet(): Promise<BakedSheetResult> {
  await ensureInkFontsLoaded();
  return bakeInkSheetRg8({
    seedId: "shot06-arc-badge",
    dstW: 320,
    dstH: 96,
    drawPass: (ctx, protectedRects) => {
      drawJitteredTextRun(
        ctx,
        REWIND_ARC_LABEL,
        160,
        58,
        {
          fontFamily: PEN_PRINT_FAMILY,
          fontSize: 36,
          seedKey: "arc:lbl",
          palette: "cobalt",
          textAlign: "center",
          halfAmplitude: true,
        },
        protectedRects
      );
      return { safeZones: [] };
    },
  });
}
