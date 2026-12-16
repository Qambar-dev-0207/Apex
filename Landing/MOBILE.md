# APEX Mobile v2 Specification (`BRANCH: mobile-v2`) — Phase 0

## 1. Prerequisite Audit (`main` at `00ed453`)

| Prerequisite Branch | Present on `main`? | Evidence & Adaptation Plan |
| --- | --- | --- |
| `perf-pass` | **Merged** | `PERF_REPORT.md`, `src/lib/perfFlags.ts`, `scripts/bench.mjs`, GPU `PerformanceMonitor` tiering are active on `main`. |
| `color-system` | **Merged** | `00ed453` (`src/lib/tokens.ts`, `tests/color-system.mjs`, `COLOR_REPORT.md`, RGBA8 semantic ink pipeline) is active on `main`. |
| `harness-story` | **Missing (not merged)** | `harness-story` exists only as an unimplemented Phase 0 branch; `main` still uses `"APEX / REEL 01"`, `"APEX plans a task as a graph..."`, and no cobalt pen tether/spool. **Adaptation**: do NOT rebuild `harness-story`. Keep existing `main` copy meaning (`"Checks its work. Undoes its mistakes."`), existing cobalt semantic system on diorama rails/gate/drawer (`tokens.ts`), and include the required Shot 01 category line (`"Local-first multi-agent Python framework"` / `"APEX plans a task as a graph..."`) in both mobile Shot 01 card & failure page without inventing unmerged `harness-story` strings. |

---

## 2. Current Mobile Audit (`<768px` on `main`)

Direct audit of current source files shows mobile visitors currently receive a degraded fallback instead of the live 3D experience:

1. **Unconditional Static Fallback Below `768px`**:
   - `src/components/StoryboardShell.tsx`: `detectAutoStatic()` (`line 27`) returns `true` whenever `window.innerWidth < 768`; `evaluate()` (`lines 80–86`) sets `mounted3D = false`, `nativeScrollActive = true` for `<768px` (also `prefers-reduced-motion`, `saveData`, `<=2` cores/GB, and `?tier=0`).
   - Mobile renders SVG diagrams in `src/components/StaticShotArtwork.tsx` (`data-static-diorama="true"`, `.static-artwork-slot` in `src/app/globals.css:284-328`) instead of WebGL.
2. **User-Facing "Reduce effects" / Tier 0 Chrome**:
   - `src/components/StoryboardHUD.tsx` (`lines 300–310`) renders `"Reduce effects"` on desktop and `"Static: ON"` on `<768px` inside the top header bar, toggling `manualReduce` in `StoryboardShell.tsx`.
   - `src/lib/perfFlags.ts` (`lines 17, 75`) exposes `QualityTier` `0` and `?tier=0`.
3. **Viewport Unit & Safe-Area Gaps**:
   - `src/app/layout.tsx` does not export `viewport` with `viewportFit: "cover"`.
   - `src/app/globals.css` (`line 59`: `min-height: 100vh`) and `src/components/ShotFrame.tsx` (`line 77`: `--shot-vh: ${shot.vh}vh`, `line 90`: `md:h-screen`) use `vh` instead of `svh`, risking vertical reflow/jumps when mobile browser toolbars show/hide.
   - `ShotFrame.tsx` (`line 30`) skips `registerStageElement` under `768px`, and `cameraFraming.ts` lacks aspect-driven portrait/landscape layout separation (`aspect < 0.85`).
4. **Runtime Sheet Baking & Heavy Mobile Scroll**:
   - `src/lib/inkSheetBakers.ts` / `inkPipeline.ts` bake six `1024×704` RGBA8 sheets on the client via 2D `<canvas>` + Worker during scroll (`~150ms` max bake time, `24.18 MB` VRAM), rather than shipping build-time baked PNG/KTX2 assets.
   - Total desktop scroll runway (`TOTAL_RUNWAY_VH = 960`) takes ~9.6 screens without portrait stage/card splitting (`58svh` stage / `38svh` bottom sheet).
   - Mobile HUD shows permanent `24 FPS` timecode bottom-right outside Shot 06 (`StoryboardHUD.tsx`) and lacks thumb-zone bottom action bars (`01` / `08`), `navigator.share`, horizontal Shot 07 swipeable card carousel, and Shot 08 `.vcf` vCard export.

---

## 3. Proposed Mobile Cut (`520svh` Total vs `960vh` Desktop — ~54% Scroll Length)

Each portrait (`aspect < 0.85`) shot splits the viewport cleanly:
- **Top Stage (`top ~58svh` minus top HUD matte)**: WebGL camera fits subject with `setViewOffset` + `fillFraction >= 0.85` of stage width; 3D lane rotates `90°` in portrait so flow moves **top-to-bottom toward the viewer**, with upright face-camera labels and blocks `>= 22%` of stage width. Zero `<Html transform>` on mobile.
- **Bottom Sheet Card (`max 38svh`)**: Plain DOM controls, serif headline `clamp(28px, 8vw, 34px)`, `16px` body, `>= 14px` details (`>= 500` weight under `16px`), contrast `>= 4.5:1`. Shots `01` and `08` add a sticky `48px` thumb-zone bottom action bar above `env(safe-area-inset-bottom)`.

| Shot | Portrait Scroll (`svh`) | Desktop (`vh`) | Surviving Story Beat(s) | Touch / Portrait Adaptation |
| --- | ---: | ---: | --- | --- |
| **01 COLD OPEN** | **65svh** | `100` | Category line + hero sheet (`Checks its work. Undoes its mistakes.`) + pen writing unsupervised | 3D sheet renders headline & category line only; controls ("Run locally" / "Share command" + install slip) live in DOM sheet + `48px` bottom thumb bar. |
| **02 PLAN** | **60svh** | `120` | 5 dashed step blocks lock top-to-bottom above pristine `src/calc.py` + `disk untouched` (Anatomy beat cut from continuous scroll to keep 02 crisp; available via optional block tap) | 90°-rotated portrait lane runs Steps `1 -> 5` top-to-bottom; upright billboard labels (`<= 3`). |
| **03 SNAPSHOT** | **60svh** | `120` | Plan locks & merged `SNAP 01..03` copies slide into cobalt `backups/harness_ts/` drawer before edits | Merged plan lock + pre-write copy into `CKPT 01..04`; single amber `SNAP 03` highlight cue. |
| **04 RUN** | **65svh** | `120` | Local `1. Inspect` grounded on desk vs Cloud `2. Plan DAG` / `3. Edit file` lifted in violet + `VERIFY` gate pass | Upright `local` / `cloud` / `VERIFY` labels; optional tap-to-inspect block card. |
| **05 FAILURE** | **55svh** | `80` | Block 4 fails `_verify()` (`SyntaxError line 2`), red `VERIFY` gate slams `REJECTED`; `external API call` (`NOT SNAPSHOTTED`) stays outside | Calm motion removes camera shake (`reduced-motion`); optional Android `navigator.vibrate(12)` on gate slam. |
| **06 REWIND** | **70svh** | `200` | Bidirectional scrub rollback: red tear-out + `shutil.copy2()` restores `SNAP 03` onto `src/calc.py`; `external API call` unaffected; **timecode visible ONLY here** counting backward | Revert log inside compact contained scroller / `<details>` inside `38svh` card; `"system rollback only"` / external-API scope preserved in full; optional double-pulse `vibrate` when restored. |
| **07 EVIDENCE** | **80svh** | `120` | 5 lab-notebook `EVAL 01..05` sheets fanned in portrait + exact metrics & caveats | Horizontal swipe carousel (`scroll-snap-x`, `overscroll-behavior-x: contain`, 5 pagination dots) bidirectional-synced to the active elevated sheet in the 3D fan + full `<details>` fallback list. |
| **08 END CARD** | **65svh** | `100` | Colophon contact sheet + Setup (`Clone` / `Install` / `Run --tui`) + QR & credits | Tabs + `Share command` + `"Save contact"` (`.vcf` vCard download) + `mailto:` + `48px` bottom thumb bar. |
| **Total** | **520svh** | **960vh** | **Full 8-shot narrative preserved (~46% shorter scroll)** | **0 static fallbacks; 0 `<Html transform>` on mobile** |

---

## 4. Shortened `390px` Copy Comparison (Every Change Listed)

All core facts, category line, Shot 07 caveats/sample counts, and Shot 06 rollback scope are **preserved without omissions**:

| Element | Desktop Copy (Unchanged on Desktop) | Portrait (`< 768px` / `aspect < 0.85`) Copy | Rationale & Preservation Check |
| --- | --- | --- | --- |
| **Header Nav Sublabel** | `/ REEL 01` | `agent harness` (compact right of wordmark, cobalt dot) | Surfaces category immediately on 320–430px header width. |
| **Shot 01 Category Line** | Implicit / `LOCAL-FIRST PYTHON // 3.10+ // MIT` | `"Local-first multi-agent Python harness."` (visible above headline at `0ms`, cobalt underline) | Satisfies mandatory category line above the fold on 320–430px without scrolling. |
| **Shot 01 Headline** | `"Checks its work. Undoes its mistakes."` | `"Checks its work. Undoes its mistakes."` (unchanged) | Headline preserved verbatim. |
| **Shot 01 Subhead** | `"APEX plans a task as a graph, snapshots before edits, and restores clean files on failure."` | `"Plans tasks as a graph, snapshots before edits, restores files on failure."` | Fits within 2 lines inside `38svh` sheet at `16px`; meaning preserved 100%. |
| **Shot 02 Body** | `"Every goal compiles into a dependency graph."` / `"Five ordered nodes lock before a single byte on disk is touched."` | `"Goal compiles into a dependency graph."` / `"Five nodes lock before disk is touched."` | Removes 4 filler words so heading fits 2 lines at `320–390px`. |
| **Shot 03 Body** | `"Snapshot first, edit second."` / `"AgentHarness copies touched files to backups/harness_<ts>/ before mutating disk."` | `"Snapshot first, edit second."` / `"Copies touched files to backups/harness_<ts>/ before writing."` | Keeps real path `backups/harness_<ts>/`, fits compact merged plan+snapshot card. |
| **Shot 04 Body** | `"Local tools run on disk. Cloud models tether above."` / `"Router sends planning to Gemini and edits to Groq while checkpoints stay on your drive."` | `"Local on disk. Cloud tethered above."` / `"Plans on Gemini, edits on Groq; checkpoints stay local."` | Keeps real model providers + local-disk distinction under `38svh`. |
| **Shot 05 Body** | `"Verification fails. Commit blocked."` / `"AgentHarness._verify() catches SyntaxError and locks done() before broken code persists."` | `"Verify fails. Commit blocked."` / `"AgentHarness._verify() catches SyntaxError and locks done()."` | Keeps real symbol names & failure mechanism cleanly in 2 lines. |
| **Shot 06 Headline** | `"Scroll to rewind to the last clean file."` | `"Scrub to rewind to the clean file."` | Same bidirectional instruction, zero wrapping overflow at 320px. |
| **Shot 06 Subhead & Scope** | `"Torn edits drop out of frame while shutil.copy2() brings SNAP 03 back to the desk."` + `"Scope: restores tracked files via shutil.copy2(); external network/API calls are not snapshotted."` | `"shutil.copy2() restores SNAP 03 cleanly."` + **Scope preserved verbatim**: `"System rollback only: restores tracked files via shutil.copy2(); external network/API calls are not snapshotted."` | Explicitly includes `"system rollback only"` scope and exact external-API disclaimer. |
| **Shot 07 Headline, Subline & Caveats (`EVIDENCE_ITEMS`)** | `"Self-authored suite timings on Windows 11."` + `"Every notebook sheet cites its exact sample count and caveats from docs/EVALUATIONS.md."` + full 5 `item.detail` strings | Heading & subline condensed to fit card (`"Self-authored Windows 11 timings."` + `"Every sheet cites exact sample counts and caveats."`); **ALL 5 `item.detail` caveats (`n=5`, `47 self-authored...`, `5-task subset`, etc.) kept 100% verbatim** inside swipeable carousel cards | Mandatory rule respected: **zero caveats or sample counts shortened or omitted**. |
| **Shot 08 Subhead** | `"Python 3.10+ required; Redis is optional and falls back automatically to local JSON."` | `"Python 3.10+ required. Redis optional; falls back to local JSON."` | Identical hardware requirement & fallback fact in compact lines. |

---

## 5. Per-Shot Portrait Labels (Upright Billboarded 3D + HUD)

Every 3D label uses upright camera-facing sprites/planes in portrait mode (`<= 4` simultaneous 3D labels + concise HUD top-left slate):

- **HUD (Portrait `< 0.85` aspect)**: Top bar (`wordmark` + `"agent harness"` + Menu button), Top-left slate (`"03 / 08"` + shot title at `13px`, weight `500`, safe-area inset), thin right-edge progress line, **timecode rendered ONLY in Shot 06** (counting backward), empty bottom HUD chrome (`01`/`08` reserve bottom for sticky thumb CTA bar).
- **Shot 01**: Sheet headline (`Checks its work. Undoes its mistakes.`), category line (`Local-first multi-agent Python framework`), zero extra 3D floating labels.
- **Shot 02**: `1. Inspect` .. `5. Run checks` (top card labels, upright), `disk untouched`, `src/calc.py`.
- **Shot 03**: `SNAPSHOT`, `SNAP 03`, `backups/harness_ts/`, `src/calc.py`.
- **Shot 04**: `RUN`, `local`, `cloud`, `VERIFY`.
- **Shot 05**: `VERIFY`, `REJECTED`, `SyntaxError line 2`, `NOT SNAPSHOTTED`.
- **Shot 06**: `RESTORE`, `shutil.copy2()`, `RESTORED`, `NOT SNAPSHOTTED`.
- **Shot 07**: `EVAL 01..05` header strips on the 5 fanned pre-baked sheets.
- **Shot 08**: `CONTACT`, `APEX`, `SCAN SOURCE REPO`.

---

## 6. Removal of Static Mode, Calm Motion & Failure Safety Net

- **Delete**:
  - `"Reduce effects"` / `"Static: ON"` nav button (`StoryboardHUD.tsx`), `manualReduce` state (`StoryboardShell.tsx`), `isStatic` / `data-static` / `data-static-mode` paths, `?tier=0` / `QualityTier` `0`, `StaticShotArtwork.tsx`, `.static-artwork-slot` CSS, and `<768px => static` / `reduced-motion => static` auto-triggers.
- **Keep & Implement Two Automatic Safety Nets**:
  1. **Calm Motion (`prefers-reduced-motion: reduce`)**: Runs full WebGL 3D storyboard deterministically under user scroll (`0..1`), disabling only time-based motion (`pen` jitter, shader boil `8Hz`, camera shake, `PaperDustVfx`, DOF, afterimage, grain flicker, pointer parallax). Intro/pen strokes snap complete immediately on arrival; camera transitions halve amplitude with shorter eases.
  2. **Failure Page (Error Boundary + Non-WebGL / Unrecoverable `webglcontextlost`)**: Renders one clean readable document composed directly from existing DOM data/mirrors (category line, headline, definition, copyable/shareable install command, docs links, and contact rows). Active WebGL attaches `webglcontextlost` / `webglcontextrestored` listeners to cleanly restore scene resources after mobile tab backgrounding rather than blanking.
- **Mobile Baking & Tier Policy**:
  - Pre-bake Shot 06/07/08 textures, hatch tiles, and blue-noise textures at build time into compact R8/RGBA8 assets under `public/baked/` (never baking `1024×704` canvases on mobile runtime), keeping mobile GPU texture memory `<= 48 MB`.
  - Mobile starts in **Tier 1** (DPR `1.5`, floor `1.0` via `PerformanceMonitor`, no DOF/afterimage/dust, no shadow maps, `mediump`, grain in-shader, render-on-demand via `invalidate()`), promotes to **Tier 2** only after `60` stable frames, and locks down one tier permanently if rolling `20s` `p95` exceeds threshold (no oscillation).
  - Aspect ratio (`aspect < 0.85` -> portrait vs landscape) selects layout independently from capability tier, so landscape phones use landscape layout at a mobile tier and portrait tablets use portrait layout.

---

**Stopping at Phase 0 for your approval.** Once approved, **Phase 1** will remove all static-mode paths, implement Calm Motion + Failure Page safety nets + `webglcontextlost` recovery, add `viewport-fit=cover` + `svh` units + native touch scroll, and build the portrait mobile shell (nav menu, HUD, bottom sheets, and `01`/`08` thumb bars).
