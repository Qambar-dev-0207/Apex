import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("C:/Users/qamba/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright");

const LANDING_DIR = "c:/Users/qamba/OneDrive/Desktop/realjarvis/Landing";
const PORT = 3098;
const URL = `http://127.0.0.1:${PORT}/?debug=1`;

const STATIC_WIDTHS = [360, 390];
const WEBGL_WIDTHS = [768, 1024, 1280, 1440, 1920];
const HEIGHTS = [640, 800, 900, 1080];
const SHOT_MIDS = [0.052, 0.167, 0.292, 0.417, 0.521, 0.667, 0.833, 0.948];

const server = spawn("npx", ["next", "start", "-p", String(PORT)], {
  cwd: LANDING_DIR,
  shell: true,
  stdio: "ignore",
});

async function waitForServer(timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Timed out waiting for production server");
}

function aabbOverlap(a, b) {
  const tol = 2.0;
  return (
    a.left < b.right - tol &&
    a.right > b.left + tol &&
    a.top < b.bottom - tol &&
    a.bottom > b.top + tol
  );
}

try {
  await waitForServer();
  const browser = await chromium.launch({
    executablePath: "C:/Users/qamba/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe",
    args: ["--enable-webgl"],
  });

  const failures = [];
  let checks = 0;

  // 1. Static Fallback Viewports (< 768px)
  const staticCtx = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const staticPage = await staticCtx.newPage();
  await staticPage.goto(URL, { waitUntil: "networkidle" });
  await staticPage.waitForTimeout(300);

  for (const w of STATIC_WIDTHS) {
    for (const h of HEIGHTS) {
      await staticPage.setViewportSize({ width: w, height: h });
      await staticPage.waitForTimeout(100);
      for (let i = 0; i < 8; i++) {
        const code = String(i + 1).padStart(2, "0");
        checks++;
        const hit = await staticPage.evaluate((shotCode) => {
          const sec = document.getElementById(`shot-${shotCode}`);
          if (!sec) return { error: "missing section" };
          sec.scrollIntoView({ behavior: "instant" });
          window.scrollBy(0, -56);
          const st = sec.querySelector("[data-stage]");
          const cd = sec.querySelector("[data-card]");
          if (!st || !cd) return { error: "missing stage or card" };
          const a = st.getBoundingClientRect();
          const b = cd.getBoundingClientRect();
          return {
            a: { left: a.left, top: a.top, right: a.right, bottom: a.bottom },
            b: { left: b.left, top: b.top, right: b.right, bottom: b.bottom },
          };
        }, code);
        if (hit.error || aabbOverlap(hit.a, hit.b)) {
          failures.push({ w, h, shot: code, reason: hit.error || "Static stage overlaps card", hit });
        }
      }
    }
  }
  await staticCtx.close();

  // 2. WebGL Viewports (>= 768px)
  const glCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const glPage = await glCtx.newPage();
  const consoleOverlaps = [];
  glPage.on("console", (msg) => {
    if (msg.type() === "error" && msg.text().includes("[APEX OVERLAP]")) {
      consoleOverlaps.push(msg.text());
    }
  });
  await glPage.goto(URL, { waitUntil: "networkidle" });
  await glPage.waitForTimeout(600);

  for (const w of WEBGL_WIDTHS) {
    for (const h of HEIGHTS) {
      await glPage.setViewportSize({ width: w, height: h });
      await glPage.waitForTimeout(200);
      for (let i = 0; i < 8; i++) {
        const code = String(i + 1).padStart(2, "0");
        checks++;
        // Scrub exact debug slider progress + scroll instant to active shot
        await glPage.evaluate(({ shotCode, mid }) => {
          const sec = document.getElementById(`shot-${shotCode}`);
          if (sec) {
            window.scrollTo({ top: sec.offsetTop + 10, behavior: "instant" });
          }
          const slider = document.querySelector("input[type='range'][aria-label='Debug scroll progress scrubber']");
          if (slider) {
            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
            setter.call(slider, String(mid));
            slider.dispatchEvent(new Event("input", { bubbles: true }));
          }
        }, { shotCode: code, mid: SHOT_MIDS[i] });

        await glPage.waitForTimeout(380);

        const rep = await glPage.evaluate(() => window.__APEX_OVERLAP_REPORT__ ?? null);
        if (!rep) {
          failures.push({ w, h, shot: code, reason: "Missing __APEX_OVERLAP_REPORT__" });
        } else if (rep.overlaps) {
          failures.push({
            w,
            h,
            shot: code,
            reason: "3D Subject Box3 intersects [data-card]",
            subjectBox: rep.subjectBox,
            stageRect: rep.stageRect,
            cardRects: rep.cardRects,
          });
        }
      }
    }
  }
  if (consoleOverlaps.length > 0) {
    failures.push({ reason: "Console logged [APEX OVERLAP]", count: consoleOverlaps.length });
  }
  await glCtx.close();

  await browser.close();
  console.log(JSON.stringify({
    totalChecks: checks,
    totalViewports: (STATIC_WIDTHS.length + WEBGL_WIDTHS.length) * HEIGHTS.length,
    failuresCount: failures.length,
    sampleFailures: failures.slice(0, 6),
  }, null, 2));
  if (failures.length > 0) process.exitCode = 1;
} finally {
  spawn("taskkill", ["/pid", String(server.pid), "/t", "/f"], { stdio: "ignore" });
}
