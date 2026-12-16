# Semantic Color System Report (`BRANCH: color-system`)

## 1. Architecture & Single Token Source
- **Token Module**: `src/lib/tokens.ts` (`SEMANTIC_TOKENS`, `PALETTE_CLASS_CODE`, `srgbHexToLinearColor`, `CSS_TOKEN_VARS`)
- **CSS Sync**: `:root` custom properties in `src/app/globals.css` (`test:colors` enforces 1:1 parity against `tokens.ts`).
- **Principle**: Archival cream paper (`#F4F1EA`) stays quiet. Color acts strictly as semantic highlighter encoding:
  - `ink` (`#14110F`): Committed agent work, code lines, body copy.
  - `cobalt` (`#1E3FD8` ink / `#DCE0EE` wash / `#1B38C2` textSafe): APEX harness infrastructure — lane rails, Verify gate arch, `backups/harness_ts/` drawer frame, station signposts, header `/ REEL 01` dot & active nav underline, Shot 01 category-line underline, Shot 07 `EVAL 0N` headers, and Shot 08 `CONTACT` tag & link squiggles.
  - `amber` (`#FFC94A` multiply highlighter / `#8A5A00` textSafe / `#F5EAD0` wash): Snapshots & honest caveats — `SNAP 01..03` luggage tags, `CKPT 01..04` divider tabs & slot accent, HUD `CKPT` underline, `"SNAP 03"` DOM swash, and baked chisel highlighter + wavy underline under honest caveat lines on Shot 07 `EVAL` sheets.
  - `green` (`#1F9D63` large mark / `#7BE0A1` highlighter / `#13663F` textSafe / `#D6E8DC` wash): Verified & restored states — passing gate lamp, tick stamps, restored Step Block `4. Verify`, green highlighter swash on restored `return a + b` in `src/calc.py`, HUD `RESTORED` indicator dot & underline.
  - `red` (`#B91C2E` on paper / `#FF6B7A` on dark letterbox): Failure, `REJECTED` plate, `SyntaxError`, torn edits, `VERIFY FAILED`, and unchanged Shot 01 italic `"Undoes"`.
  - `violet` (`#6E4BD8` ink / `#C7B3FF` highlighter / `#E6E2F0` wash): Cloud cutout, suspension strings, and `"cloud"` tape strictly inside Shot 04 (`RUN`).

---

## 2. Measured WCAG 2.2 Contrast Table (`npm run test:colors`)

| Role | Foreground | Background | Ratio | Threshold | Result |
| --- | --- | --- | --- | --- | --- |
| Primary ink on paper | `#14110F` | `#F4F1EA` | 16.67:1 | >= 4.5:1 | PASS |
| Soft ink on paper | `#33373E` | `#F4F1EA` | 10.60:1 | >= 4.5:1 | PASS |
| Cobalt ink (APEX harness) on paper | `#1E3FD8` | `#F4F1EA` | 6.75:1 | >= 4.5:1 | PASS |
| Cobalt text-safe on cobalt wash | `#1B38C2` | `#DCE0EE` | 6.67:1 | >= 4.5:1 | PASS |
| Primary ink on cobalt wash | `#14110F` | `#DCE0EE` | 14.27:1 | >= 4.5:1 | PASS |
| Amber text-safe (CKPT/SNAP labels) on paper | `#8A5A00` | `#F4F1EA` | 5.25:1 | >= 4.5:1 | PASS |
| Amber text-safe on amber wash | `#8A5A00` | `#F5EAD0` | 4.96:1 | >= 4.5:1 | PASS |
| Primary ink over amber highlighter | `#14110F` | `#FFC94A` | 12.27:1 | >= 4.5:1 | PASS |
| Green text-safe (verified/restored text) on paper | `#13663F` | `#F4F1EA` | 6.21:1 | >= 4.5:1 | PASS |
| Green text-safe on green wash | `#13663F` | `#D6E8DC` | 5.48:1 | >= 4.5:1 | PASS |
| Primary ink over green highlighter | `#14110F` | `#7BE0A1` | 11.66:1 | >= 4.5:1 | PASS |
| Green mark (ticks / passing lamp) on paper (large mark) | `#1F9D63` | `#F4F1EA` | 3.07:1 | >= 3.0:1 | PASS |
| Red ink (failure / error) on paper | `#B91C2E` | `#F4F1EA` | 5.70:1 | >= 4.5:1 | PASS |
| Red ink on red fail wash | `#B91C2E` | `#EFE0E0` | 5.02:1 | >= 4.5:1 | PASS |
| Violet ink (Shot 04 cloud) on paper | `#6E4BD8` | `#F4F1EA` | 5.09:1 | >= 4.5:1 | PASS |
| Violet text-safe on violet wash | `#5636B8` | `#E6E2F0` | 6.31:1 | >= 4.5:1 | PASS |
| Primary ink over violet highlighter | `#14110F` | `#C7B3FF` | 10.14:1 | >= 4.5:1 | PASS |
| Red-on-dark inside letterbox bar (`#111111`) | `#FF6B7A` | `#111111` | 6.87:1 | >= 4.5:1 | PASS |
| Green-on-dark inside letterbox bar (`#111111`) | `#7BE0A1` | `#111111` | 11.71:1 | >= 4.5:1 | PASS |
| Paper on dark (`#111111`) | `#F4F1EA` | `#111111` | 16.74:1 | >= 4.5:1 | PASS |

---

## 3. HSV Colored Pixel Coverage Guard (`saturation > 0.25`, limit `<= 12.0%`)

| Shot | Sample | Scroll `p` | Desktop `1440×900` (%) | Mobile `390×844` (%) | Guard |
| --- | --- | ---: | ---: | ---: | --- |
| 01 | `01_cold_open` | 0.015 | 0.24% | 1.67% | PASS |
| 02 | `02_plan` | 0.165 | 0.11% | 0.93% | PASS |
| 03 | `03_snapshot` | 0.285 | 0.86% | 1.47% | PASS |
| 04 | `04_run` | 0.415 | 1.28% | 1.58% | PASS |
| 05 | `05_failure` | 0.505 | 1.67% | 2.32% | PASS |
| 06 | `06_rewind_mid` | 0.670 | 2.42% | 6.21% | PASS |
| 06 | `06_rewind_restored` | 0.740 | 2.46% | 5.46% | PASS |
| 07 | `07_evidence` | 0.830 | 0.54% | 3.15% | PASS |
| 08 | `08_endcard` | 0.960 | 0.44% | 0.77% | PASS |

---

## 4. Ink Pipeline & Color-Vision Deficiency (CVD) Verification
- **Baked RGBA8 Sheet Pipeline (`src/lib/inkPipeline.ts` & `src/lib/inkShaderMaterial.ts`)**:
  - Baked once off-thread into mipmapped `RGBAFormat` textures (`colorSpace = THREE.SRGBColorSpace`) using optical multiply compositing over cream paper.
  - Measured active VRAM across Evidence + Contact sheets: **`24.18 MB`** (`<= 40 MB` budget).
  - Stain overlap violations across all sheets: **`0`**.
  - Per-sheet ink coverage ratio: **`6.26% – 8.29%`** (`> 1.5%` threshold).
- **Deuteranopia & Protanopia Verification**:
  - Linear-RGB CVD transforms verified across Shots `04`, `05`, `06`, and `07`.
  - Pass/fail/planned cues remain unambiguously separable by geometry and labels: tick vs. X crest, raised vs. slammed gate arm, `REJECTED` vs. `RESTORED` stamps, dashed wireframe vs. solid hatch vs. hairline cracks, and `VERIFY FAILED` vs. `RESTORED` HUD labels.
- **Reduced Motion Fallback (`prefers-reduced-motion: reduce`)**:
  - `StaticShotArtwork.tsx` renders static semantic color states (cobalt harness lane/drawer, amber `SNAP 03`/`CKPT`, Shot 04 violet cloud, red failure, green `RESTORED`).

---

## 5. Performance Regression Check (`scripts/bench.mjs final` on AMD Radeon Hardware GPU)

| Profile | Baseline `p50` / `p95` (`perf-pass`) | `color-system` `p50` / `p95` | Delta (`p95`) | Guard (`<= +5%`) |
| --- | --- | --- | ---: | --- |
| `prod_1440_dpr1_cpu1x` | `16.7ms` / `17.0ms` | `16.7ms` / `17.1ms` | `+0.59%` | PASS |
| `prod_1440_dpr2_cpu1x` | `16.7ms` / `17.3ms` | `16.7ms` / `17.0ms` | `-1.73%` | PASS |
| `prod_1440_dpr1_cpu4x` | `16.7ms` / `49.9ms` | `16.7ms` / `33.4ms` | `-33.07%` | PASS |
| `prod_1440_dpr2_cpu4x` | `16.7ms` / `33.5ms` | `16.7ms` / `33.4ms` | `-0.30%` | PASS |
| `prod_390_static_cpu6x` | `16.7ms` / `33.3ms` | `16.7ms` / `33.3ms` | `0.00%` | PASS |

Peak GPU texture memory stayed **`31.57 MB`** at DPR 1.65 (`< 80 MB` ceiling).
