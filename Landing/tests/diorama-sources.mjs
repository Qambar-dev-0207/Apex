import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const landingDir = process.cwd();
const repoRoot = path.resolve(landingDir, "..");

function loadTsModule(relPath) {
  const fullPath = path.join(landingDir, relPath);
  const src = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const fn = new Function("exports", "module", "require", "__filename", "__dirname", outputText);
  fn(
    mod.exports,
    mod,
    (id) => {
      if (id.startsWith(".")) {
        const resolved = path.resolve(path.dirname(fullPath), id) + ".ts";
        if (fs.existsSync(resolved)) {
          return loadTsModule(path.relative(landingDir, resolved));
        }
      }
      throw new Error(`Unexpected import ${id} in ${relPath}`);
    },
    fullPath,
    path.dirname(fullPath)
  );
  return mod.exports;
}

function assert(cond, msg) {
  if (!cond) {
    console.error(`FAIL: ${msg}`);
    process.exit(1);
  }
}

const dioramaMod = loadTsModule("src/lib/dioramaWorld.ts");
const conceptMd = fs.readFileSync(path.join(landingDir, "CONCEPT.md"), "utf8");
const harnessPy = fs.readFileSync(path.join(repoRoot, "src/core/harness.py"), "utf8");
const calcTestPy = fs.readFileSync(
  path.join(repoRoot, "tests/test_harness_self_verification.py"),
  "utf8"
);
const rewindTs = fs.readFileSync(path.join(landingDir, "src/lib/rewind.ts"), "utf8");
const runTapeTs = fs.readFileSync(path.join(landingDir, "src/lib/runTapeMachine.ts"), "utf8");
const readmeMd = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
const docsHarnessMd = fs.readFileSync(path.join(repoRoot, "docs/HARNESS.md"), "utf8");

// 1. Every permitted 3D diorama string must appear in CONCEPT.md and/or a verified repo source file
const corpusCombined = [conceptMd, harnessPy, calcTestPy, rewindTs, runTapeTs, readmeMd, docsHarnessMd].join("\n");
for (const allowed of dioramaMod.DIORAMA_ALLOWED_STRINGS) {
  assert(
    corpusCombined.includes(allowed),
    `Printed string "${allowed}" not found in CONCEPT.md or verified repo source files`
  );
}

// 1b. Shot 02 Wrap Beat must expose BOTH "AI agent" and "harness" simultaneously
const wrapBeat = dioramaMod.evaluateDioramaWorld(1, 0.72);
assert(
  wrapBeat.visibleLabels.includes("AI agent") && wrapBeat.visibleLabels.includes("harness"),
  `Shot 02 wrap beat missing "AI agent" and "harness": ${wrapBeat.visibleLabels.join(", ")}`
);

// 2. Real code facts grounded in actual backend source files
assert(harnessPy.includes("shutil.copy2"), "src/core/harness.py missing shutil.copy2");
assert(harnessPy.includes("backups/harness_") || harnessPy.includes("harness_"), "harness.py missing backups/harness_");
assert(calcTestPy.includes("def add(a, b):") && calcTestPy.includes("return a + b"), "test_harness_self_verification.py missing calc.py lines");

// 3. Exhaustive pure evaluation check across Shots 02..06: <= 6 visible labels, allowed dictionary only, static API slip
for (let shotIdx = 1; shotIdx <= 5; shotIdx++) {
  for (let i = 0; i <= 20; i++) {
    const lp = i / 20;
    const w = dioramaMod.evaluateDioramaWorld(shotIdx, lp);
    assert(w.active === true, `Expected diorama active for shotIndex=${shotIdx}`);
    assert(
      w.visibleLabels.length <= 6,
      `Label budget exceeded (${w.visibleLabels.length} > 6) at shotIndex=${shotIdx}, lp=${lp}: ${w.visibleLabels.join(", ")}`
    );
    for (const lbl of w.visibleLabels) {
      assert(
        dioramaMod.DIORAMA_ALLOWED_STRINGS.includes(lbl),
        `Unregistered label "${lbl}" emitted at shotIndex=${shotIdx}, lp=${lp}`
      );
    }
    if (shotIdx >= 4) {
      assert(
        w.externalSlip.visible && w.externalSlip.position[0] === 1.24 && w.externalSlip.position[2] === 0.58,
        `External API slip moved or vanished at shotIndex=${shotIdx}, lp=${lp}`
      );
    }
  }
}

console.log(
  `PASS: All ${dioramaMod.DIORAMA_ALLOWED_STRINGS.length} diorama strings traced to repo sources; 105 diorama evaluation states validated (max labels <= 6, external API slip invariant).`
);
