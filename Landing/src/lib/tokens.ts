import * as THREE from "three";

/**
 * Single semantic color source for the entire APEX experience:
 * feeds CSS custom properties on :root AND Three.js shader/material uniforms.
 *
 * Principle: cream paper (#F4F1EA) remains quiet; colour = meaning like real highlighter pens.
 */
export const SEMANTIC_TOKENS = {
  paper: {
    base: "#F4F1EA",
    tint: "#EAE5DA",
    grid: "#D2D6DC",
    shadow: "#CFC7B4",
  },
  ink: {
    /** Committed agent work & body ink (tuned to >= 17:1 on cream paper) */
    primary: "#14110F",
    soft: "#33373E",
    pencil: "#525760",
    onDark: "#F4F1EA",
  },
  cobalt: {
    /** APEX harness infrastructure: rails, gate arch, drawer frame, signposts, link squiggles */
    ink: "#1E3FD8",
    wash: "#DCE0EE", // ~12% cobalt tint over cream paper (HSV sat < 0.09)
    textSafe: "#1B38C2",
    onDark: "#9EB1FF",
  },
  amber: {
    /** Snapshots, checkpoints, CKPT tabs, drawer glow, honest caveat highlights */
    highlighter: "#FFC94A",
    wash: "#F5EAD0", // ~14% amber wash over cream paper (HSV sat < 0.16)
    textSafe: "#8A5A00", // >= 5.2:1 on cream paper
    onDark: "#FFD66E",
  },
  green: {
    /** Verified / restored states, tick stamps, passing gate lamp */
    ink: "#1F9D63", // >= 3.07:1 large marks / icons on cream
    highlighter: "#7BE0A1",
    wash: "#D6E8DC", // ~14% green wash (HSV sat < 0.09)
    textSafe: "#13663F", // >= 6.2:1 small text on cream
    onDark: "#7BE0A1",
  },
  red: {
    /** Failure / rejected / rollback-triggering error ONLY */
    ink: "#B91C2E",
    wash: "#EFE0E0", // ~12% red wash (HSV sat < 0.08)
    edgeDark: "#7D101D",
    onDark: "#FF6B7A",
  },
  violet: {
    /** Cloud-routed steps in Shot 04 RUN only */
    ink: "#6E4BD8", // >= 5.0:1 on cream
    highlighter: "#C7B3FF",
    wash: "#E6E2F0", // ~14% violet wash (HSV sat < 0.07)
    textSafe: "#5636B8",
  },
} as const;

export type InkPaletteClass = "ink" | "cobalt" | "amber" | "green" | "red" | "violet";

export const PALETTE_CLASS_CODE: Record<InkPaletteClass, number> = {
  ink: 0,
  cobalt: 1,
  amber: 2,
  green: 3,
  red: 4,
  violet: 5,
};

/**
 * Converts an sRGB hex string once to a linear-space THREE.Color for shader uniforms.
 * Avoids double gamma conversion across materials.
 */
export function srgbHexToLinearColor(hex: string): THREE.Color {
  return new THREE.Color().setStyle(hex, THREE.SRGBColorSpace);
}

/**
 * Shared immutable CSS variable dictionary derived directly from SEMANTIC_TOKENS.
 */
export const CSS_TOKEN_VARS: Record<string, string> = {
  "--paper": SEMANTIC_TOKENS.paper.base,
  "--paper-tint": SEMANTIC_TOKENS.paper.tint,
  "--paper-grid": SEMANTIC_TOKENS.paper.grid,
  "--ink": SEMANTIC_TOKENS.ink.primary,
  "--ink-soft": SEMANTIC_TOKENS.ink.soft,
  "--pencil": SEMANTIC_TOKENS.ink.pencil,
  "--cobalt-ink": SEMANTIC_TOKENS.cobalt.ink,
  "--cobalt-wash": SEMANTIC_TOKENS.cobalt.wash,
  "--cobalt-text": SEMANTIC_TOKENS.cobalt.textSafe,
  "--amber-hl": SEMANTIC_TOKENS.amber.highlighter,
  "--amber-wash": SEMANTIC_TOKENS.amber.wash,
  "--amber-text": SEMANTIC_TOKENS.amber.textSafe,
  "--green-ink": SEMANTIC_TOKENS.green.ink,
  "--green-hl": SEMANTIC_TOKENS.green.highlighter,
  "--green-wash": SEMANTIC_TOKENS.green.wash,
  "--green-text": SEMANTIC_TOKENS.green.textSafe,
  "--red-pen": SEMANTIC_TOKENS.red.ink,
  "--red-wash": SEMANTIC_TOKENS.red.wash,
  "--violet-ink": SEMANTIC_TOKENS.violet.ink,
  "--violet-hl": SEMANTIC_TOKENS.violet.highlighter,
  "--violet-wash": SEMANTIC_TOKENS.violet.wash,
};
