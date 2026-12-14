/**
 * Selected Sheet Ink Type System (verified via /dev/type-specimen):
 * - PEN DISPLAY: Caveat Brush (SIL OFL 1.1) — bold brush strokes, unambiguous Il1/O0
 * - PEN PRINT: Patrick Hand (SIL OFL 1.1) — highest OCR readability (68.6% I/l, 81.8% l/1)
 * - STAMP EXCEPTION: Special Elite (Apache 2.0) — rubber stamp only
 */

export const PEN_DISPLAY_FAMILY = "ApexCaveatBrush";
export const PEN_PRINT_FAMILY = "ApexPatrickHand";
export const STAMP_FAMILY = "ApexSpecialElite";

export const INK_FONT_FILES = [
  { family: PEN_DISPLAY_FAMILY, url: "/fonts/specimen/CaveatBrush-Regular.ttf" },
  { family: PEN_PRINT_FAMILY, url: "/fonts/specimen/PatrickHand-Regular.ttf" },
  { family: STAMP_FAMILY, url: "/fonts/specimen/SpecialElite-Regular.ttf" },
] as const;

let fontPromise: Promise<boolean> | null = null;
let fontsLoadedFlag = false;

export function areInkFontsReady(): boolean {
  return fontsLoadedFlag;
}

export function ensureInkFontsLoaded(): Promise<boolean> {
  if (typeof document === "undefined") return Promise.resolve(false);
  if (fontsLoadedFlag) return Promise.resolve(true);
  if (fontPromise) return fontPromise;

  fontPromise = (async () => {
    try {
      await Promise.all(
        INK_FONT_FILES.map(async ({ family, url }) => {
          const existing = Array.from(document.fonts).find(
            (f) => f.family === family && f.status === "loaded"
          );
          if (existing) return;
          const face = new FontFace(family, `url(${url})`);
          const loaded = await face.load();
          document.fonts.add(loaded);
        })
      );
      await document.fonts.ready;
      fontsLoadedFlag = true;
      return true;
    } catch {
      return false;
    }
  })();

  return fontPromise;
}
