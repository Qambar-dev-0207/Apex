import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("C:/Users/qamba/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright");

const ROOT = path.resolve(import.meta.dirname, "..");
const BAKED_DIR = path.join(ROOT, "public", "baked");
const SHEETS_DIR = path.join(BAKED_DIR, "sheets");
const EXEC_PATH = "C:/Users/qamba/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe";

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeGrayscalePng(width, height, pixels) {
  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0;
    pixels.copy
      ? pixels.copy(raw, y * (width + 1) + 1, y * width, (y + 1) * width)
      : raw.set(pixels.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale (R8)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function hash2d(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function generateProceduralTiles() {
  fs.mkdirSync(BAKED_DIR, { recursive: true });
  fs.mkdirSync(SHEETS_DIR, { recursive: true });

  // 1. 128x128 R8 Blue-noise approximation (spatial high-pass void-and-cluster approximation)
  const bnSize = 128;
  const rawWhite = new Float32Array(bnSize * bnSize);
  for (let y = 0; y < bnSize; y++) {
    for (let x = 0; x < bnSize; x++) {
      rawWhite[y * bnSize + x] = hash2d(x, y, 42);
    }
  }
  const bnBytes = Buffer.alloc(bnSize * bnSize);
  for (let y = 0; y < bnSize; y++) {
    for (let x = 0; x < bnSize; x++) {
      let avg = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = (x + dx + bnSize) % bnSize;
          const ny = (y + dy + bnSize) % bnSize;
          avg += rawWhite[ny * bnSize + nx];
        }
      }
      avg /= 9;
      const hp = Math.max(0, Math.min(1, 0.5 + (rawWhite[y * bnSize + x] - avg) * 1.45));
      bnBytes[y * bnSize + x] = Math.round(hp * 255);
    }
  }
  fs.writeFileSync(
    path.join(BAKED_DIR, "blue-noise-128.png"),
    encodeGrayscalePng(bnSize, bnSize, bnBytes)
  );

  // 2. 256x256 R8 Pen Cross-Hatch Tile
  const htSize = 256;
  const htBytes = Buffer.alloc(htSize * htSize);
  for (let y = 0; y < htSize; y++) {
    for (let x = 0; x < htSize; x++) {
      const diag1 = Math.abs(((x + y) % 16) - 8) < 1.25 ? 0.65 : 0;
      const diag2 = Math.abs(((x - y + 256) % 24) - 12) < 0.9 ? 0.35 : 0;
      const jitter = (hash2d(x, y, 99) - 0.5) * 0.14;
      const val = Math.max(0, Math.min(1, 1 - (diag1 + diag2) * 0.72 + jitter));
      htBytes[y * htSize + x] = Math.round(val * 255);
    }
  }
  fs.writeFileSync(
    path.join(BAKED_DIR, "hatch-256.png"),
    encodeGrayscalePng(htSize, htSize, htBytes)
  );
}

async function bakeSheetsViaBrowser() {
  const port = 3112;
  const srv = spawn("npx.cmd", ["next", "start", "-p", String(port)], {
    cwd: ROOT,
    stdio: "ignore",
    shell: true,
  });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/icon.svg`);
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 350));
  }

  const browser = await chromium.launch({
    headless: false,
    executablePath: EXEC_PATH,
    args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=d3d11"],
  });

  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${port}/?debug=1&bakeExport=1`, { waitUntil: "load" });
    await page.waitForFunction(() => Boolean(window.__APEX_EXPORT_BAKED_ASSETS__), null, {
      timeout: 25000,
    });
    const exported = await page.evaluate(async () => await window.__APEX_EXPORT_BAKED_ASSETS__());
    for (const [filename, dataUrl] of Object.entries(exported.files)) {
      const base64 = dataUrl.split(",")[1];
      fs.writeFileSync(path.join(SHEETS_DIR, filename), Buffer.from(base64, "base64"));
    }
    fs.writeFileSync(
      path.join(BAKED_DIR, "manifest.json"),
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          vramBudgetMB: 48,
          tiles: ["blue-noise-128.png", "hatch-256.png"],
          sheets: exported.meta,
        },
        null,
        2
      )
    );
    await ctx.close();
  } finally {
    await browser.close();
    spawn("taskkill", ["/PID", String(srv.pid), "/T", "/F"], { stdio: "ignore" });
  }
}

function checkMode() {
  const required = [
    path.join(BAKED_DIR, "blue-noise-128.png"),
    path.join(BAKED_DIR, "hatch-256.png"),
    path.join(BAKED_DIR, "manifest.json"),
    path.join(SHEETS_DIR, "shot07-pytest.png"),
    path.join(SHEETS_DIR, "shot07-humaneval.png"),
    path.join(SHEETS_DIR, "shot07-chroma.png"),
    path.join(SHEETS_DIR, "shot07-compass.png"),
    path.join(SHEETS_DIR, "shot07-reflex.png"),
    path.join(SHEETS_DIR, "shot08-contact.png"),
  ];
  for (const f of required) {
    if (!fs.existsSync(f)) {
      console.error(`Missing build-time baked asset: ${f}`);
      process.exit(1);
    }
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(BAKED_DIR, "manifest.json"), "utf8"));
  let totalDecodedBytes = 128 * 128 + 256 * 256;
  for (const m of Object.values(manifest.sheets)) {
    totalDecodedBytes += m.vramBytes || 0;
  }
  const mb = Number((totalDecodedBytes / (1024 * 1024)).toFixed(2));
  if (mb > 48) {
    console.error(`Pre-baked VRAM ${mb} MB exceeds 48 MB mobile budget!`);
    process.exit(1);
  }
  console.log(`PASS: Verified ${required.length} build-time baked assets (${mb} MB decoded VRAM <= 48 MB).`);
}

const mode = process.argv[2] || "tiles";
if (mode === "--check") {
  checkMode();
} else if (mode === "--sheets") {
  generateProceduralTiles();
  bakeSheetsViaBrowser().catch((e) => {
    console.error(e);
    process.exit(1);
  });
} else {
  generateProceduralTiles();
  console.log("Generated procedural R8 baked tiles in public/baked/.");
}
