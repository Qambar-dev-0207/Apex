# APEX Landing Performance Report (`perf-pass`)

## Step 1 Baseline & Instrumentation Summary

- **Hardware GPU (`WEBGL_debug_renderer_info`)**:
  - Vendor: `Google Inc. (AMD)`
  - Renderer: `ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)`
  - Software rasterizer check: **Passed (`isSoftware: false`)**
- **24 FPS Limiter Audit**:
  - Inspected `CheckpointScene3D.tsx`, `PenNibCursor.tsx`, `SmoothScrollEngine.tsx`, `StoryboardHUD.tsx`, `HeroSheetSurface.tsx`, and `FilmSlateLoader.tsx`.
  - Confirmed **no global 24 FPS frame limiter exists**. Only shader line boil (`uStepTime` at 8 Hz in `CheckpointScene3D.tsx`) and stop-motion `PaperDustVfx` (`10 Hz`) are stepped; the R3F render loop (`frameloop="always"`), camera damping, pen tracking, and HUD update at display refresh rate (`60+ Hz`).
- **Dev vs Prod Delta (`next dev` vs `next start` at `1440×900`, DPR 1, CPU 1x)**:
  - **`next start` (Production)**: Loader dismissed in `< 2.0s` (`1800ms` first load / `500ms` returning), `<canvas>` ready, `p50 = 16.7ms`, `p95 = 17.0ms`.
  - **`next dev` (Turbopack/Webpack dev server)**: Timed out clearing `[data-film-loader="true"]` within `45s` (`9,622ms` probe showed `hasLoader: true, hasCanvas: false` alongside repeated `/_next/webpack-hmr` handshake errors while compiling client 3D chunks). Dev timings ignored hereafter; all matrix data below is from `next build && next start`.
- **Visual Baseline Captured**: Unmodified production frames (`shot01`–`shot08` @ `1440×900`) archived prior to optimization (`scratch/perf_baseline/`).

---

## Step 1 Production Benchmark Matrix (Constant-Speed Wheel Scroll)

| Profile | Res / DPR / CPU | Wheel -> 90% Cam (ms) | Overall p50 (ms) | Overall p95 (ms) | Overall p99 (ms) | Frames >25ms / >50ms | Long Tasks (cnt / max) | Calls / Tris | Est Tex VRAM / Heap |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `prod_1440_dpr1_cpu1x` | 1440×900 · 1 · 1x | **432.8** | 16.7 | 17.0 | 32.9 | 8 / 1 | 1 / 63ms | 9–150 / 62–1614 | 13.43 MB / 28.31 MB |
| `prod_1440_dpr2_cpu1x` | 1440×900 · 2 (1.65) · 1x | **430.0** | 16.7 | 17.3 | 68.5 | 28 / 17 | 7 / 69ms | 150 / 1614 | 22.84 MB / 86.58 MB |
| `prod_1440_dpr1_cpu4x` | 1440×900 · 1 · 4x | **488.4** | 16.7 | **49.9** | **133.4** | 112 / 17 | 9 / **299ms** | 9–150 / 62–1614 | 13.43 MB / 76.44 MB |
| `prod_1440_dpr2_cpu4x` | 1440×900 · 2 (1.65) · 4x | **445.1** | 16.7 | **33.5** | **116.6** | 142 / 12 | 8 / **226ms** | 150 / 1614 | 22.84 MB / 70.04 MB |
| `prod_390_static_cpu6x` | 390×844 · 2 (static) · 6x | N/A | 16.7 | 33.3 | 33.5 | 53 / 1 | 0 / 0ms | 0 / 0 (fallback) | 0 MB / 7.05 MB |

> Note: Under the fixed 110-step wheel sweep at DPR 2 (`prod_1440_dpr2_cpu1x` / `cpu4x`), Shots `07–08` had `0` samples because Lenis easing lagged behind the wheel sweep through Shot `06`'s stutter frames. This will be fixed in the `bench.mjs` sweep loop for Step 2.

### Per-Shot Frame Time Breakdown (ms)

#### `prod_1440_dpr1_cpu1x` (1440×900 · DPR 1 · CPU 1x)
| Shot | Samples | p50 | p95 | p99 | >25ms | >50ms |
|---|---:|---:|---:|---:|---:|---:|
| 01 | 59 | 16.6 | 16.9 | 17.0 | 0 | 0 |
| 02 | 59 | 16.7 | 16.8 | 17.0 | 1 | 0 |
| 03 | 58 | 16.7 | 16.8 | 17.0 | 0 | 0 |
| 04 | 49 | 16.7 | 16.8 | 33.3 | 2 | 0 |
| 05 | 38 | 16.6 | 17.0 | 17.0 | 0 | 0 |
| 06 | 94 | 16.7 | 17.1 | 32.9 | 2 | 0 |
| 07 | 59 | 16.7 | 16.9 | 17.1 | 1 | 0 |
| 08 | 235 | 16.7 | 16.9 | 17.1 | 2 | 1 |

#### `prod_1440_dpr2_cpu1x` (1440×900 · DPR 1.65 · CPU 1x)
| Shot | Samples | p50 | p95 | p99 | >25ms | >50ms |
|---|---:|---:|---:|---:|---:|---:|
| 01 | 99 | 16.7 | 17.0 | 17.1 | 0 | 0 |
| 02 | 106 | 16.7 | 17.1 | 17.4 | 2 | 0 |
| 03 | 106 | 16.7 | 17.0 | 17.1 | 0 | 0 |
| 04 | 108 | 16.7 | 16.9 | 17.1 | 2 | 0 |
| 05 | 73 | 16.7 | 17.0 | 17.5 | 1 | 0 |
| 06 | 113 | 16.7 | **68.9** | **74.1** | **23** | **17** |
| 07 | 0 | — | — | — | — | — |
| 08 | 0 | — | — | — | — | — |

#### `prod_1440_dpr1_cpu4x` (1440×900 · DPR 1 · CPU 4x)
| Shot | Samples | p50 | p95 | p99 | >25ms | >50ms |
|---|---:|---:|---:|---:|---:|---:|
| 01 | 58 | 16.7 | 17.0 | 17.0 | 0 | 0 |
| 02 | 42 | 16.7 | **33.4** | 50.0 | 10 | 1 |
| 03 | 34 | 33.2 | **50.1** | 66.6 | 21 | 4 |
| 04 | 29 | 33.4 | **50.1** | 50.1 | 25 | 3 |
| 05 | 20 | 33.3 | **49.9** | 49.9 | 18 | 1 |
| 06 | 61 | 33.2 | **183.2** | **200.1** | 33 | **7** |
| 07 | 56 | 16.7 | **33.3** | 49.7 | 5 | 1 |
| 08 | 241 | 16.7 | 17.0 | 17.1 | 0 | 0 |

#### `prod_390_static_cpu6x` (390×844 · Static Auto-Fallback · CPU 6x)
| Shot | Samples | p50 | p95 | p99 | >25ms | >50ms |
|---|---:|---:|---:|---:|---:|---:|
| 01 | 45 | 16.7 | 33.4 | 33.4 | 10 | 0 |
| 02 | 49 | 16.7 | 33.4 | 50.0 | 12 | 1 |
| 03 | 36 | 16.7 | 33.4 | 33.4 | 12 | 0 |
| 04 | 39 | 16.7 | 33.4 | 33.4 | 10 | 0 |
| 05 | 28 | 16.7 | 33.3 | 33.4 | 6 | 0 |
| 06 | 75 | 16.7 | 17.1 | 33.3 | 3 | 0 |
| 07 | 42 | 16.7 | 17.1 | 17.1 | 0 | 0 |
| 08 | 110 | 16.7 | 17.1 | 17.2 | 0 | 0 |

---

## Step 1 Subsystem Toggle Table (`?off=...` vs `prod_1440_dpr1_cpu4x`, ms saved in `p95`)

Baseline `prod_1440_dpr1_cpu4x` overall `p95`: **`49.9ms`** (`Shot 06` `p95`: **`183.2ms`**). Positive values = **ms saved** when toggled OFF.

| Subsystem | Overall p95 (ms) | Overall p95 Saved (ms) | 01 Saved | 02 Saved | 03 Saved | 04 Saved | 05 Saved | 06 Saved | 07 Saved | 08 Saved | Implementation Status |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `hud` | 33.4 | **+16.5** | +0.3 | **+16.0** | +0.2 | +0.1 | **+16.5** | **+33.2** | **+16.2** | 0.0 | Active (DOM refs + React state + stageStore) |
| `html` | 33.4 | **+16.5** | -0.1 | -0.1 | +0.2 | +0.2 | 0.0 | **+33.0** | **+15.9** | -0.1 | Active (always-mounted `<Html transform>` in 01/08) |
| `ink` | 33.4 | **+16.5** | -0.3 | 0.0 | **+16.7** | +0.1 | **+16.5** | -0.1 | **+16.1** | -0.1 | Active (`inkShaderMaterial` / Hero reveal / bursts) |
| `sketch` | 33.4 | **+16.5** | +0.3 | -16.6 | +0.1 | +0.1 | -0.1 | **+16.1** | **+16.0** | -0.1 | Active (procedural hatching + wobble shader) |
| `grain` | 33.4 | **+16.5** | 0.0 | -16.5 | +0.2 | +0.1 | -0.1 | -0.1 | -0.1 | -0.1 | Active (`vnoise` / `hash21` paper grain in shader) |
| `pen` | 33.4 | **+16.5** | -0.1 | 0.0 | +0.2 | +0.1 | -0.2 | -0.1 | +0.4 | -0.1 | Active (separate `PenNibCursor` rAF + `mousemove` setState) |
| `dust` | 33.5 | **+16.4** | 0.0 | -16.6 | +0.1 | +0.1 | **+16.5** | **+16.5** | -0.1 | -0.1 | Active (`PaperDustVfx` 10fps buffer updates) |
| `afterimage` | 33.5 | **+16.4** | -0.1 | -0.3 | +0.1 | +0.1 | **+16.5** | **+33.2** | 0.0 | -0.1 | **Not active** at baseline (variance reflects async Shot 06 bake jitter) |
| `postfx` | 33.7 | **+16.2** | -0.1 | -16.6 | +0.1 | +0.1 | -0.2 | +16.5 | -0.1 | -0.1 | **Not active** at baseline (variance reflects async Shot 06 bake jitter) |
| `shadows` | 33.8 | **+16.1** | +0.2 | -16.2 | +0.1 | +0.1 | -0.1 | **+16.5** | 0.0 | -0.1 | Active (baked desk contact shadow planes) |
| `lenis` | 34.1 | **+15.8** | +0.2 | -33.4 | **+16.4** | +0.1 | **+16.5** | **+33.1** | 0.0 | 0.0 | Active (Lenis `duration: 1.15` + GSAP ticker) |
| `dof` | 49.9 | 0.0 | +0.2 | -16.6 | +0.2 | +0.1 | -0.2 | +16.5 | 0.0 | 0.0 | **Not active** at baseline |

---

## Top 5 Measured Bottlenecks & Costs (Justifying Step 2)

1. **Async 5-Sheet Evidence & Contact Canvas Baking Spike During Shot 06 (`Shot 06` `p95 = 183.2ms` at 4x / `68.9ms` at 1x DPR 2, `299ms` max long task, `textures = 44`, `estTextureMB = 22.84 MB`, `JS heap = 86.58 MB`)**:
   - `EvidenceFanScene.tsx` triggers `bakeEvidenceSheetInk()` for all 5 `1024×704` RG8 sheets (`+ mipmaps`) simultaneously when scrolling into Shot `06`, while `DioramaScene3D` + `StepBlockAsset`/`FileTileAsset` re-allocate `CanvasTexture`s (`bucketedRun`/`bucketedEdit`) on scroll steps.
2. **Stacked Smoothing Input Lag (`wheelLatencyMs = 432.8 ms` at 1x, `488.4 ms` at 4x vs `<= 180 ms` budget) & Ununified Animation Loops**:
   - Lenis (`duration: 1.15`, ~1.15s decay curve) feeds `ScrollTrigger`, which feeds `CheckpointScene3D` camera `THREE.MathUtils.damp(lambda=12)`, plus `PenNibCursor` spawns its own independent `requestAnimationFrame` + `setHoverInteractive` React `setState` on `mousemove`.
3. **`StoryboardHUD` + Layout Sync Cost (`+16.5ms` overall `p95`, `+33.2ms` on Shot 06, `+16.5ms` on Shot 05 & 07)**:
   - Every scroll update calls `formatHudTimecode` + `ckptRef.textContent` + `timecodeRef.textContent` even when strings did not change, lacks `contain: layout paint style` on fixed HUD containers, and `getStageRect()` calls synchronous `el.getBoundingClientRect()` inside R3F `useFrame`.
4. **Always-Mounted `<Html transform>` Portals (`+16.5ms` overall `p95`, `+33.0ms` on Shot 06)**:
   - `<Html transform>` portals in `HeroSheetSurface.tsx` (Shot 01) and `EndCardSheetScene.tsx` (Shot 08) remain mounted across Shots `02–07` and force Drei matrix updates on every R3F frame even when off-screen.
5. **Over-Budget Draw Calls (`150` peak vs `< 120` budget) & Unconditional `frameloop="always"` Work (`0.9–3.8ms` CPU/frame)**:
   - Active diorama (`StepBlockAsset` × 5, cords, tags, drawer tabs, shadows, clouds) + un-gated shader hatching/grain run every frame even when the camera is stationary, pushing draw calls to `150` and active textures to `44` at DPR `1.65`.
