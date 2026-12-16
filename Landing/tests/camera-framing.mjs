import fs from "fs";
import path from "path";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const ROOT = path.resolve(import.meta.dirname, "..");

// Load TypeScript scene modules directly so this test runs the EXACT projection code used in CheckpointScene3D
const moduleCache = new Map();
function loadTsModule(tsFilePath) {
  const norm = path.normalize(tsFilePath);
  if (moduleCache.has(norm)) return moduleCache.get(norm);

  const source = fs.readFileSync(norm, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: norm,
  });

  const mod = { exports: {} };
  moduleCache.set(norm, mod.exports);

  const localRequire = (specifier) => {
    if (specifier.startsWith(".")) {
      const target = path.resolve(path.dirname(norm), specifier);
      const tsPath = target.endsWith(".ts") ? target : `${target}.ts`;
      if (fs.existsSync(tsPath)) return loadTsModule(tsPath);
    }
    return require(specifier);
  };

  const fn = new Function("exports", "require", "module", "__filename", "__dirname", outputText);
  fn(mod.exports, localRequire, mod, norm, path.dirname(norm));
  moduleCache.set(norm, mod.exports);
  return mod.exports;
}

const {
  DESKTOP_MIN_FILL_FRACTION,
  MOBILE_MIN_FILL_FRACTION,
  MAX_FILL_DELTA_PER_001,
  solveCameraFromFraming,
} = loadTsModule(path.join(ROOT, "src/lib/cameraFraming.ts"));

const { getShotState } = loadTsModule(path.join(ROOT, "src/lib/shots.ts"));

const VIEWPORTS = [
  { name: "1440x900", width: 1440, height: 900, minFill: DESKTOP_MIN_FILL_FRACTION },
  { name: "1920x1080", width: 1920, height: 1080, minFill: DESKTOP_MIN_FILL_FRACTION },
  { name: "390x844", width: 390, height: 844, minFill: MOBILE_MIN_FILL_FRACTION },
];

const STEP = 0.0025;
const TOTAL_STEPS = Math.round(1 / STEP);
const failures = [];
const tableByVp = {};

for (const vp of VIEWPORTS) {
  const samples = [];
  for (let i = 0; i <= TOTAL_STEPS; i++) {
    const p = Number((i * STEP).toFixed(4));
    const s = getShotState(p);
    const solved = solveCameraFromFraming(s.framing, vp.width, vp.height, {
      subjectYawY: s.subjectYawY,
      shakeOffset: [0, 0, 0], // check deterministic keyframed camera path cleanly
    });

    const box = solved.projectedStack;
    const fill = solved.achievedFillFraction;

    // (a) projected width fraction >= clamp (unless shot opted out with explanation)
    if (!s.framing.fillClampOptOutReason && fill + 0.002 < vp.minFill) {
      failures.push(
        `[CLAMP] ${vp.name} p=${p.toFixed(4)} (${s.shot.id}): fill=${fill.toFixed(3)} < ${vp.minFill}`
      );
    }

    // (b) whole stack inside viewport (and in portrait, inside top stage above 62% card zone)
    const maxBottom = vp.width / vp.height < 0.85 ? vp.height * 0.62 : vp.height + 1;
    if (box.left < -1 || box.right > vp.width + 1 || box.top < -1 || box.bottom > maxBottom) {
      failures.push(
        `[OUT-OF-BOUNDS] ${vp.name} p=${p.toFixed(4)} (${s.shot.id}): box=[${box.left.toFixed(1)}, ${box.top.toFixed(1)}, ${box.right.toFixed(1)}, ${box.bottom.toFixed(1)}] outside ${vp.width}x${Math.round(maxBottom)}`
      );
    }

    samples.push({ p, shotId: s.shot.id, fill, dist: solved.distance, deliberate: Boolean(s.framing.deliberateMove) });
  }

  // (c) fillFraction changes by <= 8% per 0.01 progress (4 steps) unless deliberateMove
  for (let i = 0; i + 4 < samples.length; i++) {
    const a = samples[i];
    const b = samples[i + 4];
    if (a.deliberate || b.deliberate) continue;
    const relDelta = Math.abs(b.fill - a.fill) / Math.max(0.01, a.fill);
    const absDelta = Math.abs(b.fill - a.fill);
    if (absDelta > MAX_FILL_DELTA_PER_001 || relDelta > MAX_FILL_DELTA_PER_001) {
      failures.push(
        `[JUMP >8%/0.01] ${vp.name} p=${a.p.toFixed(4)}->${b.p.toFixed(4)}: ${a.fill.toFixed(3)}->${b.fill.toFixed(3)} (abs=${absDelta.toFixed(3)}, rel=${(relDelta * 100).toFixed(1)}%)`
      );
    }
  }

  tableByVp[vp.name] = samples;
}

// Print compact verification table at 0.05 increments plus critical 0.00..0.25 transition at 0.025 increments
console.log("=== CAMERA FRAMING BUILD GATE (steps=0.0025 across 1440x900, 1920x1080, 390x844) ===");
console.log("p       | shot    | 1440x900 fill (dist) | 1920x1080 fill (dist) | 390x844 fill (dist)");
for (let i = 0; i <= TOTAL_STEPS; i++) {
  const p = Number((i * STEP).toFixed(4));
  if (p <= 0.25 ? i % 10 === 0 : i % 20 === 0) {
    const a = tableByVp["1440x900"][i];
    const b = tableByVp["1920x1080"][i];
    const c = tableByVp["390x844"][i];
    console.log(
      `${p.toFixed(4)} | ${a.shotId.padEnd(7)} | ${a.fill.toFixed(3)} (${a.dist.toFixed(2).padStart(5)})        | ${b.fill.toFixed(3)} (${b.dist.toFixed(2).padStart(5)})         | ${c.fill.toFixed(3)} (${c.dist.toFixed(2).padStart(5)})`
    );
  }
}

if (failures.length > 0) {
  console.error("\nCAMERA FRAMING GATE FAILED:");
  for (const err of failures.slice(0, 20)) console.error("  " + err);
  if (failures.length > 20) console.error(`  ...and ${failures.length - 20} more.`);
  process.exit(1);
}

console.log(`\nPASS: Checked ${TOTAL_STEPS + 1} samples x ${VIEWPORTS.length} viewports (${(TOTAL_STEPS + 1) * VIEWPORTS.length} states). 0 failures.`);
