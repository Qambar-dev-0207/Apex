import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("C:/Users/qamba/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright");

const LANDING_DIR = "c:/Users/qamba/OneDrive/Desktop/realjarvis/Landing";
const PORT = 3098;
const URL = `http://127.0.0.1:${PORT}/?debug=1`;

const VIEWPORT_CASES = [
  { name: "360x800-portrait", width: 360, height: 800, touch: true },
  { name: "390x844-portrait", width: 390, height: 844, touch: true },
  { name: "768x1024-tablet", width: 768, height: 1024, touch: true },
  { name: "1024x768-landscape", width: 1024, height: 768, touch: false },
  { name: "1440x900-desktop", width: 1440, height: 900, touch: false },
  { name: "1920x1080-desktop", width: 1920, height: 1080, touch: false },
];

const SHOT_MIDS = [0.04, 0.19, 0.31, 0.435, 0.525, 0.7, 0.82, 0.95];

const server = spawn("npx.cmd", ["next", "start", "-p", String(PORT)], {
  cwd: LANDING_DIR,
  shell: true,
  stdio: "ignore",
});

async function waitForServer(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/icon.svg`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Timed out waiting for production server");
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    headless: false,
    executablePath: "C:/Users/qamba/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe",
    args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=d3d11"],
  });

  const failures = [];
  let checks = 0;

  for (const vp of VIEWPORT_CASES) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      hasTouch: vp.touch,
      isMobile: vp.width < 800,
    });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      try {
        sessionStorage.setItem("apex_slate_seen", "1");
      } catch {}
    });
    const consoleOverlaps = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && msg.text().includes("[APEX OVERLAP]")) {
        consoleOverlaps.push(msg.text());
      }
    });

    await page.goto(URL, { waitUntil: "load", timeout: 45000 });
    await page.waitForFunction(() => !document.querySelector("[data-film-loader='true']"), null, {
      timeout: 12000,
    }).catch(() => {});
    await page.waitForTimeout(450);

    for (let i = 0; i < 8; i++) {
      const code = String(i + 1).padStart(2, "0");
      checks++;
      await page.evaluate(({ shotCode, mid }) => {
        const sec = document.getElementById(`shot-${shotCode}`);
        if (sec) {
          window.scrollTo({ top: sec.offsetTop + 10, behavior: "instant" });
        }
        window.__APEX_SET_DEBUG_PROGRESS__?.(mid);
      }, { shotCode: code, mid: SHOT_MIDS[i] });

      await page.waitForTimeout(420);

      const rep = await page.evaluate(() => window.__APEX_OVERLAP_REPORT__ ?? null);
      if (!rep) {
        failures.push({ vp: vp.name, shot: code, reason: "Missing __APEX_OVERLAP_REPORT__" });
      } else if (rep.overlaps) {
        failures.push({
          vp: vp.name,
          shot: code,
          reason: "3D Subject Box3 intersects visible [data-card]",
          subjectBox: rep.subjectBox,
          stageRect: rep.stageRect,
          cardRects: rep.cardRects,
        });
      }
    }

    if (consoleOverlaps.length > 0) {
      failures.push({ vp: vp.name, reason: "Console logged [APEX OVERLAP]", count: consoleOverlaps.length });
    }
    await ctx.close();
  }

  await browser.close();
  console.log(JSON.stringify({
    totalChecks: checks,
    totalViewports: VIEWPORT_CASES.length,
    failuresCount: failures.length,
    sampleFailures: failures.slice(0, 8),
  }, null, 2));
  if (failures.length > 0) process.exitCode = 1;
} finally {
  spawn("taskkill", ["/pid", String(server.pid), "/t", "/f"], { stdio: "ignore" });
}
