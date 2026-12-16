import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const tokensSrc = fs.readFileSync(path.join(root, "src/lib/tokens.ts"), "utf8");
const cssSrc = fs.readFileSync(path.join(root, "src/app/globals.css"), "utf8");

function hexToRgb(hex) {
  const clean = hex.replace("#", "").trim();
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const l1 = relLuminance(fg);
  const l2 = relLuminance(bg);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

// Parse hexes from tokens.ts so tests fail if tokens.ts changes into non-compliant pairs
function extractTokenHex(pathKey) {
  const [group, prop] = pathKey.split(".");
  const groupRe = new RegExp(`${group}:\\s*\\{([\\s\\S]*?)\\n\\s*\\}`, "m");
  const gm = tokensSrc.match(groupRe);
  if (!gm) throw new Error(`Missing token group ${group} in tokens.ts`);
  const propRe = new RegExp(`${prop}:\\s*["'](#?[0-9A-Fa-f]{6})["']`);
  const pm = gm[1].match(propRe);
  if (!pm) throw new Error(`Missing token ${pathKey} in tokens.ts`);
  return pm[1].toUpperCase();
}

const paperBase = extractTokenHex("paper.base");
const inkPrimary = extractTokenHex("ink.primary");
const inkSoft = extractTokenHex("ink.soft");
const inkOnDark = extractTokenHex("ink.onDark");
const cobaltInk = extractTokenHex("cobalt.ink");
const cobaltText = extractTokenHex("cobalt.textSafe");
const cobaltWash = extractTokenHex("cobalt.wash");
const amberHl = extractTokenHex("amber.highlighter");
const amberText = extractTokenHex("amber.textSafe");
const amberWash = extractTokenHex("amber.wash");
const greenInk = extractTokenHex("green.ink");
const greenHl = extractTokenHex("green.highlighter");
const greenText = extractTokenHex("green.textSafe");
const greenWash = extractTokenHex("green.wash");
const redInk = extractTokenHex("red.ink");
const redWash = extractTokenHex("red.wash");
const redOnDark = extractTokenHex("red.onDark");
const greenOnDark = extractTokenHex("green.onDark");
const violetInk = extractTokenHex("violet.ink");
const violetText = extractTokenHex("violet.textSafe");
const violetWash = extractTokenHex("violet.wash");
const violetHl = extractTokenHex("violet.highlighter");

// Verify CSS :root stays in sync with tokens.ts
const cssPairs = [
  ["--paper", paperBase],
  ["--ink", inkPrimary],
  ["--ink-soft", inkSoft],
  ["--cobalt-ink", cobaltInk],
  ["--cobalt-wash", cobaltWash],
  ["--cobalt-text", cobaltText],
  ["--amber-hl", amberHl],
  ["--amber-wash", amberWash],
  ["--amber-text", amberText],
  ["--green-ink", greenInk],
  ["--green-hl", greenHl],
  ["--green-wash", greenWash],
  ["--green-text", greenText],
  ["--red-pen", redInk],
  ["--red-wash", redWash],
  ["--violet-ink", violetInk],
  ["--violet-hl", violetHl],
  ["--violet-wash", violetWash],
];

for (const [cssVar, expectedHex] of cssPairs) {
  const re = new RegExp(`${cssVar}:\\s*(#[0-9A-Fa-f]{6})`, "i");
  const m = cssSrc.match(re);
  if (!m || m[1].toUpperCase() !== expectedHex) {
    throw new Error(`CSS sync mismatch for ${cssVar}: expected ${expectedHex}, found ${m?.[1]}`);
  }
}

const CHECKS = [
  { role: "Primary ink on paper", fg: inkPrimary, bg: paperBase, min: 4.5 },
  { role: "Soft ink on paper", fg: inkSoft, bg: paperBase, min: 4.5 },
  { role: "Cobalt ink (APEX harness) on paper", fg: cobaltInk, bg: paperBase, min: 4.5 },
  { role: "Cobalt text-safe on cobalt wash", fg: cobaltText, bg: cobaltWash, min: 4.5 },
  { role: "Primary ink on cobalt wash", fg: inkPrimary, bg: cobaltWash, min: 4.5 },
  { role: "Amber text-safe (CKPT/SNAP labels) on paper", fg: amberText, bg: paperBase, min: 4.5 },
  { role: "Amber text-safe on amber wash", fg: amberText, bg: amberWash, min: 4.5 },
  { role: "Primary ink over amber highlighter", fg: inkPrimary, bg: amberHl, min: 4.5 },
  { role: "Green text-safe (verified/restored text) on paper", fg: greenText, bg: paperBase, min: 4.5 },
  { role: "Green text-safe on green wash", fg: greenText, bg: greenWash, min: 4.5 },
  { role: "Primary ink over green highlighter", fg: inkPrimary, bg: greenHl, min: 4.5 },
  { role: "Green mark (ticks / passing lamp) on paper (large mark)", fg: greenInk, bg: paperBase, min: 3.0 },
  { role: "Red ink (failure / error) on paper", fg: redInk, bg: paperBase, min: 4.5 },
  { role: "Red ink on red fail wash", fg: redInk, bg: redWash, min: 4.5 },
  { role: "Violet ink (Shot 04 cloud) on paper", fg: violetInk, bg: paperBase, min: 4.5 },
  { role: "Violet text-safe on violet wash", fg: violetText, bg: violetWash, min: 4.5 },
  { role: "Primary ink over violet highlighter", fg: inkPrimary, bg: violetHl, min: 4.5 },
  { role: "Red-on-dark inside letterbox bar (#111111)", fg: redOnDark, bg: "#111111", min: 4.5 },
  { role: "Green-on-dark inside letterbox bar (#111111)", fg: greenOnDark, bg: "#111111", min: 4.5 },
  { role: "Paper on dark (#111111)", fg: inkOnDark, bg: "#111111", min: 4.5 },
];

console.log("| Role | Foreground | Background | Ratio | Threshold | Pass |");
console.log("| --- | --- | --- | --- | --- | --- |");

let failures = 0;
for (const c of CHECKS) {
  const ratio = contrastRatio(c.fg, c.bg);
  const ok = ratio >= c.min;
  if (!ok) failures++;
  console.log(
    `| ${c.role} | \`${c.fg}\` | \`${c.bg}\` | ${ratio.toFixed(2)}:1 | >= ${c.min.toFixed(1)}:1 | ${ok ? "PASS" : "FAIL"} |`
  );
}

if (failures > 0) {
  console.error(`\n[color-system] FAILED: ${failures} contrast pair(s) below threshold.`);
  process.exit(1);
}

console.log(`\n[color-system] All ${CHECKS.length} semantic contrast pairs & CSS token variables verified.`);
