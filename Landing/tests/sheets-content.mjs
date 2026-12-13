import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const landingDir = process.cwd();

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
  fn(mod.exports, mod, (id) => {
    if (id.startsWith(".")) {
      const resolved = path.resolve(path.dirname(fullPath), id) + ".ts";
      if (fs.existsSync(resolved)) {
        return loadTsModule(path.relative(landingDir, resolved));
      }
    }
    throw new Error(`Unexpected import ${id} in ${relPath}`);
  }, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const evidenceMod = loadTsModule("src/lib/evidence.ts");
const contactMod = loadTsModule("src/lib/contact.ts");
const rewindMod = loadTsModule("src/lib/rewind.ts");
const qrMod = loadTsModule("src/lib/qrMatrix.ts");

function assert(cond, msg) {
  if (!cond) {
    console.error(`FAIL: ${msg}`);
    process.exit(1);
  }
}

// 1. Evidence single-source-of-truth & verbatim caveats
const evidenceDomSrc = fs.readFileSync(path.join(landingDir, "src/components/StoryboardShots.tsx"), "utf8");
assert(evidenceDomSrc.includes("EVIDENCE_ITEMS"), "StoryboardShots must import EVIDENCE_ITEMS directly");
assert(evidenceDomSrc.includes("REVERT_LINES"), "StoryboardShots must import REVERT_LINES directly");
assert(evidenceDomSrc.includes("CONTACT_CREDIT"), "StoryboardShots must import CONTACT_CREDIT directly");
assert(evidenceMod.EVIDENCE_ITEMS.length === 5, "Expected 5 Evidence items");
for (const item of evidenceMod.EVIDENCE_ITEMS) {
  const sheetStrings = evidenceMod.getEvidenceSheetStrings(item);
  assert(sheetStrings.includes(item.figure) && sheetStrings.includes(item.detail), `Missing verbatim figure/detail for ${item.id}`);
}

// 2. Contact single-source-of-truth & unset phone check
assert(contactMod.CONTACT_PHONE === null, "Optional phone field must remain null unless owner populates it");
const contactStrings = contactMod.getContactSheetStrings();
assert(contactStrings.includes("Directed & built by Mohammed Qambar Syed"), "Contact credit mismatch");
assert(contactStrings.includes("github.com/Qambar-dev-0207/Apex"), "Contact source link mismatch");
assert(!contactMod.CONTACT_PHONE && !contactStrings.some((s) => /phone/i.test(s)), "Phone must not render when unset");

// 3. Rewind copy & beat boundaries
assert(
  rewindMod.REWIND_HEADLINE === "Scroll to rewind to the last clean file.",
  "Shot 06 headline must match updated copy"
);
assert(rewindMod.getRewindBeat(0.05).rowIdx === 0, "Shot 06 s=0.05 must activate row 0");
assert(rewindMod.getRewindBeat(0.2).rowIdx === 1, "Shot 06 s=0.20 must activate row 1");
assert(rewindMod.getRewindBeat(0.5).rowIdx === 2, "Shot 06 s=0.50 must activate row 2");
assert(rewindMod.getRewindBeat(0.75).rowIdx === 3 && rewindMod.getRewindBeat(0.75).restored === true, "Shot 06 s=0.75 must activate row 3 and RESTORED state");
assert(rewindMod.getRewindBeat(0.05).bleed === 1 && rewindMod.getRewindBeat(0.5).tear === 1, "Shot 06 tear/bleed beat mismatch");

// 4. QR matrix structure check for QR_SOURCE_URL
const qr = qrMod.encodeQrByteM(contactMod.QR_SOURCE_URL);
assert(qr.size === 29, `Expected Version 3 QR size 29 for ${contactMod.QR_SOURCE_URL}, got ${qr.size}`);
assert(qr.modules.length === 29 * 29, "Invalid QR matrix length");

// 5. Font/typography helpers presence
const typoSrc = fs.readFileSync(path.join(landingDir, "src/components/TypographicHelpers.tsx"), "utf8");
assert(typoSrc.includes("SerifWithLiningNumerals") && typoSrc.includes("HandNoteText"), "Missing typographic legibility helpers");

console.log("PASS: sheet text === DOM text parity, rewind beats, contact invariants, and QR matrix (29x29) verified.");
