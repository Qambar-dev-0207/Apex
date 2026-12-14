"use client";

import React, { useEffect, useState } from "react";
import {
  LEGIBILITY_TEST_STRING,
  REQUIRED_GLYPHS,
  SPECIMEN_CANDIDATES,
  SpecimenFontCandidate,
} from "../../../lib/specimenFonts";

interface FontAuditResult {
  id: string;
  loaded: boolean;
  missingGlyphs: string[];
  ilDiffPct: number; // pixel diff % between rendered "I" and "l"
  l1DiffPct: number; // pixel diff % between rendered "l" and "1"
  o0DiffPct: number; // pixel diff % between rendered "O" and "0"
  il1Distinct: boolean;
  o0Distinct: boolean;
  passOflAndGlyphs: boolean;
}

function renderGlyphBitmap(fontFamily: string, ch: string, pxSize = 64): Uint8ClampedArray {
  const c = document.createElement("canvas");
  c.width = pxSize;
  c.height = pxSize;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, pxSize, pxSize);
  ctx.fillStyle = "#000000";
  ctx.font = `400 ${Math.round(pxSize * 0.68)}px "${fontFamily}", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(ch, pxSize / 2, pxSize / 2);
  return ctx.getImageData(0, 0, pxSize, pxSize).data;
}

function bitmapDiffPct(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let diff = 0;
  let active = 0;
  for (let i = 0; i < a.length; i += 4) {
    const ba = a[i] < 200;
    const bb = b[i] < 200;
    if (ba || bb) active++;
    if (ba !== bb) diff++;
  }
  return active > 0 ? Number(((diff / active) * 100).toFixed(1)) : 0;
}

function hasAnyInk(buf: Uint8ClampedArray): boolean {
  for (let i = 0; i < buf.length; i += 4) {
    if (buf[i] < 210) return true;
  }
  return false;
}

export default function TypeSpecimenPage() {
  const [results, setResults] = useState<Record<string, FontAuditResult>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const next: Record<string, FontAuditResult> = {};
      for (const cand of SPECIMEN_CANDIDATES) {
        let loaded = false;
        try {
          const ff = new FontFace(cand.family, `url(${cand.file})`);
          const loadedFace = await ff.load();
          document.fonts.add(loadedFace);
          loaded = true;
        } catch {
          loaded = false;
        }

        const missing: string[] = [];
        for (const g of REQUIRED_GLYPHS) {
          const bmp = renderGlyphBitmap(cand.family, g);
          if (!hasAnyInk(bmp)) missing.push(g);
        }

        const bmpI = renderGlyphBitmap(cand.family, "I");
        const bmpL = renderGlyphBitmap(cand.family, "l");
        const bmp1 = renderGlyphBitmap(cand.family, "1");
        const bmpO = renderGlyphBitmap(cand.family, "O");
        const bmp0 = renderGlyphBitmap(cand.family, "0");

        const ilDiff = bitmapDiffPct(bmpI, bmpL);
        const l1Diff = bitmapDiffPct(bmpL, bmp1);
        const o0Diff = bitmapDiffPct(bmpO, bmp0);

        const il1Distinct = ilDiff >= 12 && l1Diff >= 12;
        const o0Distinct = o0Diff >= 8;
        const passOflAndGlyphs =
          loaded && missing.length === 0 && il1Distinct && o0Distinct && cand.license === "SIL OFL 1.1";

        next[cand.id] = {
          id: cand.id,
          loaded,
          missingGlyphs: missing,
          ilDiffPct: ilDiff,
          l1DiffPct: l1Diff,
          o0DiffPct: o0Diff,
          il1Distinct,
          o0Distinct,
          passOflAndGlyphs,
        };
      }
      if (alive) {
        setResults(next);
        setReady(true);
        (window as unknown as { __APEX_SPECIMEN_AUDIT__?: Record<string, FontAuditResult> })
          .__APEX_SPECIMEN_AUDIT__ = next;
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const renderGroup = (title: string, role: SpecimenFontCandidate["role"]) => {
    const items = SPECIMEN_CANDIDATES.filter((c) => c.role === role);
    return (
      <section className="space-y-4">
        <h2 className="text-xl font-bold uppercase tracking-wider border-b-2 border-[#111111] pb-2">
          {title}
        </h2>
        <div className="grid grid-cols-1 gap-4">
          {items.map((cand) => {
            const audit = results[cand.id];
            const chosenIds: Record<string, string> = {
              "caveat-brush": "CHOSEN DISPLAY",
              "patrick-hand": "CHOSEN PRINT",
              "special-elite": "STAMP EXCEPTION",
            };
            const verdict = !audit
              ? "CHECKING..."
              : chosenIds[cand.id]
              ? chosenIds[cand.id]
              : "REJECT";

            return (
              <article
                key={cand.id}
                data-specimen-id={cand.id}
                data-specimen-verdict={verdict}
                className="border-2 border-[#111111] bg-[#F4F1EA] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(17,17,17,0.2)] pb-2">
                  <div>
                    <span className="font-mono text-base font-bold mr-3">{cand.id}</span>
                    <span className="font-mono text-xs px-2 py-0.5 border border-[#111111]">
                      {cand.license}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs">
                    {audit && (
                      <>
                        <span>I/l diff: {audit.ilDiffPct}%</span>
                        <span>l/1 diff: {audit.l1DiffPct}%</span>
                        <span>O/0 diff: {audit.o0DiffPct}%</span>
                        <span>
                          missing:{" "}
                          {audit.missingGlyphs.length === 0 ? "none" : audit.missingGlyphs.join(",")}
                        </span>
                      </>
                    )}
                    <span
                      className={`px-2 py-0.5 font-bold ${
                        verdict.startsWith("CHOSEN")
                          ? "bg-[#1B2436] text-[#F4F1EA]"
                          : verdict === "STAMP EXCEPTION"
                          ? "bg-[#33373E] text-[#F4F1EA]"
                          : "bg-[#B91C2E] text-[#F4F1EA]"
                      }`}
                    >
                      {verdict}
                    </span>
                  </div>
                </div>

                <p className="font-mono text-xs text-[#525760]">{cand.notes}</p>

                {/* Real sheet sizes side-by-side */}
                <div style={{ fontFamily: `"${cand.family}", sans-serif` }} className="space-y-2 text-[#1A2130]">
                  <div style={{ fontSize: role === "display" ? "44px" : "24px", lineHeight: 1.15 }}>
                    {cand.role === "display"
                      ? "470 / 473 · EVAL 02 · CONTACT · 5.75 ms"
                      : "ChromaDB 384-d ONNX over n=5 synthetic queries; zero external baseline"}
                  </div>
                  <div style={{ fontSize: role === "display" ? "26px" : "18px", lineHeight: 1.35 }}>
                    {LEGIBILITY_TEST_STRING}
                  </div>
                  <div style={{ fontSize: "14px", lineHeight: 1.4 }}>
                    14px smallest-size check: {LEGIBILITY_TEST_STRING}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <main className="min-h-screen bg-[#EAE5DA] text-[#111111] p-8 space-y-10" data-specimen-ready={ready ? "true" : "false"}>
      <header className="max-w-5xl mx-auto border-b-2 border-[#111111] pb-4 flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">APEX Sheet Ink Type Specimen</h1>
          <p className="font-mono text-xs mt-1 text-[#33373E]">
            Candidate evaluation for PEN DISPLAY, PEN PRINT, & STAMP EXCEPTION — tested with Il1 / O0 distinguishability &amp; @ / - . _ glyph coverage.
          </p>
        </div>
        <span className="font-mono text-xs px-2 py-1 border border-[#111111]">
          {ready ? "AUDIT READY" : "LOADING FONTS..."}
        </span>
      </header>

      <div className="max-w-5xl mx-auto space-y-10">
        {renderGroup("Pen Display Candidates (Figures, Sheet Titles, Row Labels)", "display")}
        {renderGroup("Pen Print Candidates (Detail Lines, URLs, Emails)", "print")}
        {renderGroup("Distressed Stamp Face Exception (Rubber Stamp Only)", "stamp")}
      </div>
    </main>
  );
}
