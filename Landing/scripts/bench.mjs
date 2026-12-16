import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("C:/Users/qamba/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules/playwright");
const { PNG } = require("C:/Users/qamba/.gemini/antigravity/brain/9b59930e-5fae-4f30-b815-7c9a9743d0cb/scratch/node_modules/pngjs");

const EXEC_PATH = "C:/Users/qamba/AppData/Local/ms-playwright/chromium-1255/chrome-win64/chrome.exe";
const LANDING_DIR = process.cwd();
const BASELINE_DIR =
  "C:/Users/qamba/.gemini/antigravity/brain/9b59930e-5fae-4f30-b815-7c9a9743d0cb/scratch/perf_baseline";
const COMPARE_DIR =
  "C:/Users/qamba/.gemini/antigravity/brain/9b59930e-5fae-4f30-b815-7c9a9743d0cb/scratch/perf_compare";

const SUBSYSTEMS = [
  "postfx",
  "dof",
  "dust",
  "grain",
  "afterimage",
  "html",
  "ink",
  "shadows",
  "sketch",
  "hud",
  "lenis",
  "pen",
];

function startNextServer(mode, port) {
  if (mode === "dev") {
    const lockPath = path.join(LANDING_DIR, ".next", "dev", "lock");
    try {
      if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
    } catch {}
  }
  const args =
    mode === "dev"
      ? ["next", "dev", "-p", String(port)]
      : ["next", "start", "-p", String(port)];
  const proc = spawn("npx.cmd", args, {
    cwd: LANDING_DIR,
    stdio: ["ignore", "pipe", "pipe"],
    shell: true,
  });
  let logs = "";
  proc.stdout?.on("data", (d) => {
    logs += String(d);
  });
  proc.stderr?.on("data", (d) => {
    logs += String(d);
  });

  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${mode} server timeout\nLogs:\n${logs.slice(-800)}`)),
      90000
    );
    const checkReady = async () => {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/icon.svg`);
        if (res.ok) {
          clearTimeout(timer);
          resolve(proc);
          return;
        }
      } catch {}
      setTimeout(checkReady, 500);
    };
    checkReady();
  });
}

function killServer(proc) {
  if (!proc?.pid) return;
  try {
    spawn("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
  } catch {}
}

function percentile(sorted, pct) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * pct));
  return Number(sorted[idx].toFixed(2));
}

function summarizeDeltas(deltas) {
  if (!deltas.length) {
    return { count: 0, mean: 0, p50: 0, p95: 0, p99: 0, gt25: 0, gt50: 0 };
  }
  const sorted = [...deltas].sort((a, b) => a - b);
  const sum = deltas.reduce((a, b) => a + b, 0);
  return {
    count: deltas.length,
    mean: Number((sum / deltas.length).toFixed(2)),
    p50: percentile(sorted, 0.5),
    p95: percentile(sorted, 0.95),
    p99: percentile(sorted, 0.99),
    gt25: deltas.filter((d) => d > 25).length,
    gt50: deltas.filter((d) => d > 50).length,
  };
}

function pixelDiffPct(bufA, bufB) {
  const a = PNG.sync.read(bufA);
  const b = PNG.sync.read(bufB);
  if (a.width !== b.width || a.height !== b.height) return 100;
  let diff = 0;
  const total = a.width * a.height;
  for (let i = 0; i < a.data.length; i += 4) {
    const d =
      Math.abs(a.data[i] - b.data[i]) +
      Math.abs(a.data[i + 1] - b.data[i + 1]) +
      Math.abs(a.data[i + 2] - b.data[i + 2]);
    if (d > 14) diff++;
  }
  return Number(((diff / total) * 100).toFixed(4));
}

async function assertHardwareGpu(page) {
  const info = await page.evaluate(() => {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return { ok: false, renderer: "NO_WEBGL", vendor: "NONE" };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const vendor = String(ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR));
    const renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    return {
      ok: true,
      vendor,
      renderer,
      isSoftware: /swiftshader|llvmpipe|software rasterizer/i.test(renderer),
    };
  });
  if (!info.ok || info.isSoftware) {
    throw new Error(`Invalid WebGL GPU renderer for benchmark: ${info.renderer}`);
  }
  return info;
}

async function captureBaselineFrames(browser, baseUrl, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("apex_slate_seen", "1");
    } catch {}
  });
  await page.goto(`${baseUrl}/?debug=1`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof window.__APEX_SET_DEBUG_PROGRESS__ === "function", null, { timeout: 20000 });
  await page.waitForFunction(() => !document.querySelector("[data-film-loader='true']"), null, { timeout: 10000 });
  await page.waitForTimeout(400);

  const pts = [
    { name: "shot01", p: 0.04 },
    { name: "shot02", p: 0.215 },
    { name: "shot03", p: 0.305 },
    { name: "shot04", p: 0.435 },
    { name: "shot05", p: 0.525 },
    { name: "shot06", p: 0.72 },
    { name: "shot07", p: 0.82 },
    { name: "shot08", p: 0.94 },
  ];

  const buffers = {};
  for (const pt of pts) {
    await page.evaluate((val) => window.__APEX_SET_DEBUG_PROGRESS__(val), pt.p);
    await page.waitForTimeout(350);
    const buf = await page.screenshot({ path: path.join(outDir, `${pt.name}.png`) });
    buffers[pt.name] = buf;
  }
  await ctx.close();
  return buffers;
}

async function runWheelScrollBench(
  browser,
  { baseUrl, query, width, height, dpr, cpuThrottle, label, measureWheelLatency = true }
) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
  });
  const page = await ctx.newPage();
  const client = await ctx.newCDPSession(page);
  if (cpuThrottle > 1) {
    await client.send("Emulation.setCPUThrottlingRate", { rate: cpuThrottle });
  }

  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("apex_slate_seen", "1");
    } catch {}
  });

  const url = `${baseUrl}/?${query}`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !document.querySelector("[data-film-loader='true']"), null, {
    timeout: 45000,
  });
  await page.waitForTimeout(450);

  // Measure wheel-to-90% camera/scroll latency (desktop/WebGL modes)
  let wheelLatencyMs = null;
  if (width >= 768 && measureWheelLatency) {
    await page.waitForFunction(() => Boolean(window.__APEX_CAMERA_STATE__), null, { timeout: 10000 }).catch(() => {});
    await page.evaluate(() => {
      window.__WHEEL_TRACE__ = [];
      window.__WHEEL_TRACKING__ = true;
      const track = () => {
        if (!window.__WHEEL_TRACKING__) return;
        const c = window.__APEX_CAMERA_STATE__;
        window.__WHEEL_TRACE__.push({
          t: performance.now(),
          scrollY: window.scrollY,
          p: c?.p ?? 0,
          pitch: c?.pitch ?? 0,
          yaw: c?.yaw ?? 0,
        });
        requestAnimationFrame(track);
      };
      requestAnimationFrame(track);
    });
    const tWheelStart = await page.evaluate(() => performance.now());
    await client.send("Input.dispatchMouseEvent", {
      type: "mouseWheel",
      x: Math.round(width * 0.5),
      y: Math.round(height * 0.5),
      deltaX: 0,
      deltaY: 800,
    });
    await page.waitForTimeout(1800);
    wheelLatencyMs = await page.evaluate((tStart) => {
      window.__WHEEL_TRACKING__ = false;
      const trace = window.__WHEEL_TRACE__ || [];
      if (trace.length < 2) return null;
      const startP = trace[0].p;
      const endP = trace[trace.length - 1].p;
      const deltaP = endP - startP;
      if (Math.abs(deltaP) < 0.005) return null;
      const targetP = startP + deltaP * 0.9;
      const hit = trace.find((pt) => (deltaP > 0 ? pt.p >= targetP : pt.p <= targetP));
      return hit ? Number((hit.t - tStart).toFixed(1)) : null;
    }, tWheelStart);

    // Return to top cleanly before full constant-speed scroll benchmark
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
  }

  // Start rAF delta & longtask sampler
  await page.evaluate(() => {
    window.__BENCH_REC__ = {
      active: true,
      lastT: performance.now(),
      allDeltas: [],
      byShot: [[], [], [], [], [], [], [], []],
      longTasks: [],
      cpuFrames: [],
      drawCalls: [],
      triangles: [],
    };
    if (typeof PerformanceObserver !== "undefined") {
      try {
        window.__BENCH_OBS__ = new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            window.__BENCH_REC__.longTasks.push({
              start: e.startTime,
              dur: Number(e.duration.toFixed(1)),
              shot:
                document.querySelector("[data-hud-item='tl']")?.textContent?.trim()?.slice(0, 2) ||
                "00",
            });
          }
        });
        window.__BENCH_OBS__.observe({ entryTypes: ["longtask"] });
      } catch {}
    }
    const loop = (now) => {
      const rec = window.__BENCH_REC__;
      if (!rec || !rec.active) return;
      const dt = now - rec.lastT;
      rec.lastT = now;
      if (dt > 0 && dt < 500) {
        rec.allDeltas.push(dt);
        const totalMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const rawP = Math.min(1, Math.max(0, window.scrollY / totalMax));
        const pm = window.__APEX_PERF_METRICS__;
        // Estimate shot index from VH proportions (100,120,120,120,80,200,120,100 = 960)
        const vhEnds = [100 / 960, 220 / 960, 340 / 960, 460 / 960, 540 / 960, 740 / 960, 860 / 960, 1];
        let sIdx = 7;
        for (let i = 0; i < 8; i++) {
          if (rawP <= vhEnds[i]) {
            sIdx = i;
            break;
          }
        }
        rec.byShot[sIdx].push(dt);
        if (pm) {
          rec.cpuFrames.push(pm.cpuFrameMs);
          rec.drawCalls.push(pm.calls);
          rec.triangles.push(pm.triangles);
        }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });

  // Dispatch constant-speed wheel events scrolling cleanly top -> bottom over ~4.2 seconds
  const steps = 110;
  const scrollH = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  const deltaPerStep = Math.ceil((scrollH + 600) / steps);
  for (let i = 0; i < steps; i++) {
    await client.send("Input.dispatchMouseEvent", {
      type: "mouseWheel",
      x: Math.round(width * 0.5),
      y: Math.round(height * 0.5),
      deltaX: 0,
      deltaY: deltaPerStep,
    });
    await page.waitForTimeout(34);
  }
  await page.waitForTimeout(450);

  const rawResult = await page.evaluate(() => {
    const rec = window.__BENCH_REC__;
    rec.active = false;
    window.__BENCH_OBS__?.disconnect();
    const pm = window.__APEX_PERF_METRICS__ ?? null;
    const perfMem = performance.memory ? Number((performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null;
    return {
      allDeltas: rec.allDeltas,
      byShot: rec.byShot,
      longTasks: rec.longTasks,
      perfMetrics: pm,
      perfMem,
    };
  });

  await ctx.close();

  const perShot = rawResult.byShot.map((arr, idx) => ({
    shot: `0${idx + 1}`,
    ...summarizeDeltas(arr),
  }));

  return {
    label,
    width,
    height,
    dpr,
    cpuThrottle,
    wheelLatencyMs,
    overall: summarizeDeltas(rawResult.allDeltas),
    perShot,
    longTaskCount: rawResult.longTasks.length,
    maxLongTaskMs:
      rawResult.longTasks.length > 0
        ? Math.max(...rawResult.longTasks.map((l) => l.dur))
        : 0,
    perfMetrics: rawResult.perfMetrics,
    jsHeapMB: rawResult.perfMetrics?.usedJSHeapMB ?? rawResult.perfMem,
  };
}

async function run() {
  const modeArg = process.argv[2] || "step1";
  const PORT_PROD = 3440;
  const PORT_DEV = 3441;

  const browser = await chromium.launch({
    executablePath: EXEC_PATH,
    headless: false,
  });

  const prodServer = modeArg === "dev-only" ? null : await startNextServer("prod", PORT_PROD);
  const prodUrl = `http://127.0.0.1:${PORT_PROD}`;

  try {
    if (modeArg === "dev-only") {
      const devServer = await startNextServer("dev", PORT_DEV);
      try {
        const probeCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const probePage = await probeCtx.newPage();
        probePage.on("pageerror", (e) => console.error("[dev-pageerror]", e.message));
        probePage.on("console", (m) => {
          if (m.type() === "error" || m.type() === "warning") {
            console.error(`[dev-${m.type()}]`, m.text());
          }
        });
        probePage.on("response", (r) => {
          if (r.status() >= 400) console.error(`[dev-http-${r.status()}]`, r.url());
        });
        await probePage.addInitScript(() => {
          try { sessionStorage.setItem("apex_slate_seen", "1"); } catch {}
        });
        const tBoot0 = performance.now();
        await probePage.goto(`http://127.0.0.1:${PORT_DEV}/?perf=1`, { waitUntil: "domcontentloaded", timeout: 90000 });
        await probePage.waitForTimeout(8500);
        const loaderAfter = await probePage.evaluate(() => ({
          hasLoader: Boolean(document.querySelector("[data-film-loader='true']")),
          hasCanvas: Boolean(document.querySelector("canvas")),
          elapsedMs: Math.round(performance.now()),
        }));
        console.error("[dev-probe-state]", JSON.stringify({ ...loaderAfter, wallMs: Math.round(performance.now() - tBoot0) }));
        const gpuInfo = await assertHardwareGpu(probePage);
        await probeCtx.close();
        console.log(JSON.stringify({ gpuInfo, loaderAfter, devNote: loaderAfter.hasLoader ? "next dev stalled hydrating/compiling client chunk (>8.5s) vs <1.5s next start" : "dev cleared loader" }, null, 2));
      } finally {
        killServer(devServer);
      }
      return;
    }
    // 0. Assert hardware GPU before running any benchmark
    const probeCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const probePage = await probeCtx.newPage();
    await probePage.goto(`${prodUrl}/?perf=1`, { waitUntil: "domcontentloaded" });
    const gpuInfo = await assertHardwareGpu(probePage);
    await probeCtx.close();

    if (modeArg === "compare-baseline") {
      fs.mkdirSync(COMPARE_DIR, { recursive: true });
      const cmp = await captureBaselineFrames(browser, prodUrl, COMPARE_DIR);
      const diffs = {};
      for (const name of Object.keys(cmp)) {
        const basePath = path.join(BASELINE_DIR, `${name}.png`);
        if (fs.existsSync(basePath)) {
          diffs[name] = pixelDiffPct(fs.readFileSync(basePath), cmp[name]);
        }
      }
      console.log(JSON.stringify({ gpuInfo, diffs }, null, 2));
      return;
    }

    // Step 1: Capture baseline visuals FIRST before any perf changes
    if (modeArg === "step1") {
      await captureBaselineFrames(browser, prodUrl, BASELINE_DIR);
    }

    // Full production matrix
    const profiles = [
      { width: 1440, height: 900, dpr: 1, cpuThrottle: 1, query: "perf=1", label: "prod_1440_dpr1_cpu1x" },
      { width: 1440, height: 900, dpr: 2, cpuThrottle: 1, query: "perf=1", label: "prod_1440_dpr2_cpu1x" },
      { width: 1440, height: 900, dpr: 1, cpuThrottle: 4, query: "perf=1", label: "prod_1440_dpr1_cpu4x" },
      { width: 1440, height: 900, dpr: 2, cpuThrottle: 4, query: "perf=1", label: "prod_1440_dpr2_cpu4x" },
      { width: 390, height: 844, dpr: 2, cpuThrottle: 6, query: "perf=1", label: "prod_390_static_cpu6x" },
    ];

    const matrix = [];
    for (const prof of profiles) {
      matrix.push(await runWheelScrollBench(browser, { baseUrl: prodUrl, ...prof }));
    }

    // Subsystem toggle table (?off=...) at 1440x900 DPR 1 CPU 4x
    const baseline4x = matrix.find((m) => m.label === "prod_1440_dpr1_cpu4x");
    const toggles = [];
    if (modeArg === "step1") {
      for (const sub of SUBSYSTEMS) {
        const res = await runWheelScrollBench(browser, {
          baseUrl: prodUrl,
          query: `perf=1&off=${sub}`,
          width: 1440,
          height: 900,
          dpr: 1,
          cpuThrottle: 4,
          label: `off_${sub}`,
          measureWheelLatency: sub === "lenis" || sub === "hud" || sub === "pen",
        });
        const perShotSaved = res.perShot.map((s, idx) => ({
          shot: s.shot,
          p95SavedMs: Number(((baseline4x.perShot[idx]?.p95 ?? 0) - s.p95).toFixed(2)),
          p50SavedMs: Number(((baseline4x.perShot[idx]?.p50 ?? 0) - s.p50).toFixed(2)),
        }));
        toggles.push({
          subsystem: sub,
          overallP50: res.overall.p50,
          overallP95: res.overall.p95,
          overallP95SavedMs: Number((baseline4x.overall.p95 - res.overall.p95).toFixed(2)),
          overallP50SavedMs: Number((baseline4x.overall.p50 - res.overall.p50).toFixed(2)),
          perShotSaved,
        });
      }
    }

    // Write production results immediately to scratch so dev pass never risks losing them
    const partialPath =
      "C:/Users/qamba/.gemini/antigravity/brain/9b59930e-5fae-4f30-b815-7c9a9743d0cb/scratch/step1_prod_partial.json";
    fs.writeFileSync(partialPath, JSON.stringify({ gpuInfo, matrix, toggles }, null, 2));

    // Measure Dev vs Prod delta LAST after prod matrix finishes so .next/ stays untouched during prod runs
    let devResult = null;
    if (modeArg === "step1") {
      killServer(prodServer);
      prodServer = null;
      await new Promise((r) => setTimeout(r, 800));
      const devServer = await startNextServer("dev", PORT_DEV);
      try {
        // Warm initial dev compilation completely before measuring wheel-scroll
        const warmCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const warmPage = await warmCtx.newPage();
        await warmPage.addInitScript(() => {
          try { sessionStorage.setItem("apex_slate_seen", "1"); } catch {}
        });
        await warmPage.goto(`http://127.0.0.1:${PORT_DEV}/?perf=1`, { waitUntil: "load", timeout: 90000 });
        await warmPage.waitForFunction(() => !document.querySelector("[data-film-loader='true']"), null, {
          timeout: 30000,
        }).catch(() => {});
        await warmPage.waitForTimeout(1000);
        await warmCtx.close();

        devResult = await runWheelScrollBench(browser, {
          baseUrl: `http://127.0.0.1:${PORT_DEV}`,
          query: "perf=1",
          width: 1440,
          height: 900,
          dpr: 1,
          cpuThrottle: 1,
          label: "dev_1440_dpr1_cpu1x",
        });
      } finally {
        killServer(devServer);
      }
    }

    console.log(JSON.stringify({ gpuInfo, devResult, matrix, toggles }, null, 2));
  } finally {
    await browser.close();
    if (prodServer) killServer(prodServer);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
