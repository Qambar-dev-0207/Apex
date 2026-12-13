# APEX — Storyboard Architecture & Repo Audit (`THE CHECKPOINT STACK`)

> **Phase 0 Deliverable** — Audited from repository state before writing implementation code.  
> **Concept:** The page *is* the checkpoint loop. A fixed 3D WebGL desk of paper sheets sits behind semantic HTML storyboard frames. Scrolling down moves the camera through planning, snapshotting, execution, verification failure, rollback, evidence, and setup; scrolling back literally rewinds the stack.

---

## 1. Repository Audit

### 1.1 Workspace & Stack (`Landing/package.json`)
- **Framework:** `next@16.2.9` (App Router, `next build --webpack`), `react@19.2.4`, `react-dom@19.2.4`, `typescript@^5`, `@tailwindcss/postcss@^4`.
- **Installed Runtime Packages:** `three@^0.186.1`, `@types/three@^0.186.0`, `motion@^12.43.0`, `lucide-react@^1.27.0`.
- **Packages Required for Phase 1–2 (not yet installed):**
  - `lenis` (and `lenis/react`, **never** `@studio-freight/lenis`)
  - `gsap` (for `ScrollTrigger` synced to `lenis.on('scroll', ScrollTrigger.update)` and `gsap.ticker`)
  - `@react-three/fiber` (`^9.x` for React 19 compatibility), `@react-three/drei` (`^10.x` for `PerformanceMonitor`, `<Html>`-free procedural/adaptive pipeline), `maath` (damped camera/sheet smoothing in `useFrame`)
- **Canonical URL & Metadata Target:** `https://apex-livid-six.vercel.app`, author `Mohammed Qambar Syed` (`https://github.com/Qambar-dev-0207`), `Python 3.10+`, `MIT License`.

### 1.2 Git Working Tree Note (Tokens & Fonts Baseline)
- **Committed `HEAD` (`465999a`):** Established the **ink-on-paper** visual system inside `Landing/src/app/globals.css` and `Landing/src/app/layout.tsx`:
  - `--paper`: `#F4F1EA` (cream graph paper base)
  - `--paper-tint`: `#EAE5DA`
  - `--paper-grid`: `#D2D6DC` (hairline 24px grid lines)
  - `--ink`: `#111111` (black ballpoint/marker ink)
  - `--ink-soft`: `#33373E`
  - `--pencil`: `#525760` (`--pencil-line`: `#7B8089` for planned dashed states)
  - `--red-pen`: `#B91C2E` (red pen — constrained strictly to Shots 05–06, active nav mark, and CTA hover dot)
  - `--shadow-ink`: `4px 4px 0 var(--ink)`
- **Fonts in `HEAD` (`465999a`):**
  - Display: `Instrument_Serif` (`--font-display`, normal + italic)
  - Mono: `IBM_Plex_Mono` (`--font-mono`, 400/500)
  - Body sans (`IBM_Plex_Sans`) & Handwriting (`Covered_By_Your_Grace`)
  - **Minimalism Rule Reconciliation:** To enforce *"Two typefaces max (existing display for hero and shot titles, mono for everything else, handwriting only for margin notes)"*, drop body sans (`IBM_Plex_Sans` / `Plus_Jakarta_Sans`) entirely so body copy renders in clean `IBM_Plex_Mono`, titles in the existing display face (`Instrument_Serif`), and margin callouts optionally in `Covered_By_Your_Grace` (if counted strictly as annotation ornamentation; zero sans body font loaded). *Note for Phase 1 kickoff: confirm whether `Instrument_Serif` (`HEAD`) stays or if chunky display should use `Bowlby_One` from the earlier pen-and-ink draft.*
- **Uncommitted Working Tree State:** Currently contains dark-obsidian redesign edits from the preceding task (`HeroScene3D.tsx`, `RecoveryScene3D.tsx`, dark `globals.css`, etc.). Phase 1 will reset `Landing/` cleanly to `465999a` (`HEAD`) tokens/ink identity before building the 8-shot storyboard system (keeping `HeroScene3D.tsx`/`RecoveryScene3D.tsx` replaced cleanly by the new `CheckpointStack` R3F canvas).

### 1.3 Verified Product Claims, Links, & Install Command
- **Install Command (verified `HEAD:HeroSection.tsx` & `GetStartedSection.tsx`):**
  ```bash
  git clone https://github.com/Qambar-dev-0207/Apex.git && cd Apex && pip install -r requirements.txt && python main.py --tui
  ```
- **Step Tabs preserved for Shot 08 (`GetStartedSection`):**
  1. `Clone`: `git clone https://github.com/Qambar-dev-0207/Apex.git && cd Apex`
  2. `Install`: `pip install -r requirements.txt`
  3. `Run --tui`: `python main.py --tui` / `APEX_SOVEREIGN=1 python main.py --tui`
- **All Nav Items & Links Preserved:**
  - `How it works` → Shot 02 (`#shot-02`)
  - `Models & Data` → Shot 04 (`#shot-04`)
  - `Recovery` → Shot 06 (`#shot-06`)
  - `Evidence` → Shot 07 (`#shot-07`)
  - `Get started` → Shot 08 (`#shot-08`)
  - External links: `https://github.com/Qambar-dev-0207/Apex`, `.../blob/main/README.md`, `.../blob/main/ARCHITECTURE.md`, `.../blob/main/docs/EVALUATIONS.md`
- **Real Codebase Truths (`src/core/harness.py`, `src/routers/router.py`, `docs/EVALUATIONS.md`, `scratch/eval_results.json`):**
  - **Snapshots (`src/core/harness.py:667, 801`):** `AgentHarness` copies touched files via `shutil.copy2(abs_path, backup)` into `backups/harness_<ts>/` before the first write.
  - **Verification (`src/core/harness.py:693–752`):** `_verify()` runs `ast.parse()` on Python files, `json.load()` on JSON, and auto-detected tests; failure sets `_last_verify_failed = True` and rejects `AgentHarness.done()`.
  - **Guardrails (`scratch/eval_results.json`):** Rejects `.env`, `.git/config`, and `../` path traversal (`path blocked`), rejects ambiguous multi-match edits; external API/network side effects outside tracked files are **not** snapshotted.
  - **Routing (`ModelsSection` / `src/routers/router.py`):** Local vs Cloud split — `local: reflex` / Ollama (`qwen2.5-coder:latest`, `nomic-embed-text:latest` via `APEX_SOVEREIGN=1`) stays on desk; Cloud (`gemini-3.8-flash` DAG planner, `qwen/qwen3.8-27b` Groq default / `mimo-v2.5-pro` via Xiaomi when `USE_XIAOMI_MIMO=1`, `openai/gpt-oss-20b`, OpenRouter failover) lifts off the desk over API.
  - **Evidence Metrics (`docs/EVALUATIONS.md`, `scratch/eval_results.json`):**
    1. `470 / 473` pytest tests passed (`99.37%`, 47 files, `10m 10s`, self-authored suite; `22 / 23` local `test_e2e_full_apex.py` re-run)
    2. `5 / 5` HumanEval-Lite coding tasks (`22` assertions, Python 3.13 / Windows 11)
    3. `Recall@3 = 1.0`, `MRR = 1.0` ChromaDB 384-d ONNX retrieval (`n=5` synthetic queries, no external baseline)
    4. `5.75 ms` mean CodeCompass AST lookup (`668.80 ms` cold build, `5%–12%` token ratio)
    5. `0.003 ms` p95 warm / `44.67 ms` mean cold Reflex regex skip (`n=250`, skips LLM for regex hits only)

---

## 2. Scroll Engine, Frame Architecture, & Budget Contract

### 2.1 Master ScrollTimeline (`960vh` Total Desktop Runway)
One master `ScrollTrigger` attached to `#storyboard-runway` writes normalized progress `scrollRef.current.progress` (`0..1`), `velocity`, and `activeShotIndex` (`0..7`) into a mutable ref/store read inside `useFrame`—**zero React re-renders per scroll tick**.

| Shot | Title | Length | Normalized `p` | Nav Link | Camera Move Label |
|---|---|---|---|---|---|
| `01` | COLD OPEN | `100vh` | `0.0000 – 0.1042` | `#shot-01` (Overview) | `WIDE LOCK — ESTABLISH` |
| `02` | PLAN | `120vh` | `0.1042 – 0.2292` | `How it works` (`#shot-02`) | `TILT DOWN +32°` |
| `03` | SNAPSHOT | `120vh` | `0.2292 – 0.3542` | `#shot-03` | `PUSH IN 2s` |
| `04` | RUN | `120vh` | `0.3542 – 0.4792` | `Models & Data` (`#shot-04`) | `TRACK RIGHT + LIFT` |
| `05` | FAILURE | `80vh` | `0.4792 – 0.5625` | `#shot-05` | `SMASH CUT (2F SHAKE)` |
| `06` | REWIND | `200vh` | `0.5625 – 0.7708` | `Recovery` (`#shot-06`) | `DOLLY BACK 3s` |
| `07` | EVIDENCE | `120vh` | `0.7708 – 0.8958` | `Evidence` (`#shot-07`) | `OVERHEAD FAN OUT` |
| `08` | END CARD | `100vh` | `0.8958 – 1.0000` | `Get started` (`#shot-08`) | `SETTLE DESK — CREDITS` |

### 2.2 Persistent HUD & Storyboard Chrome
- **Top edge:** `2px` solid `#111111` ink pen-line progress bar driven smoothly via `scaleX(progress)`.
- **Top bar:** Sticky ruled strip (`PAPER #F4F1EA`), wordmark `APEX`, the 5 exact nav items (`How it works`, `Models & Data`, `Recovery`, `Evidence`, `Get started`) with red active mark only, `Reduce effects` toggle, and `Sound: OFF/ON` toggle (Web Audio procedural pen scratch, disabled until user gesture).
- **Bottom-left HUD:** Mono telemetry `SHOT 03/08 — SNAPSHOT`.
- **Bottom-right HUD:** `MM:SS:FF` film timecode (`24fps` nominal over `40s` runtime = `00:00:00` → `00:40:00`) driven by `progress`.
- **Right edge HUD:** Minimal filmstrip of `8` tiny crop-framed thumbnails; clicking calls `lenis.scrollTo("#shot-0X")`.
- **Shot Frame Language:** Pen-drawn SVG corner crop marks (`stroke-dashoffset` draw-on on entry), directional hand-drawn camera-move arrow (`DOLLY BACK 3s` etc.) that draws on and fades, mono shot metadata + handwriting margin note beneath frame, `>= 70%` open negative space showing the 3D desk behind.

### 2.3 Static Fallback & Performance Guardrails
- **Automatic Static Storyboard Trigger:** `prefers-reduced-motion: reduce`, `!webgl2/webgl`, `navigator.connection.saveData === true`, low-power hint (`navigator.hardwareConcurrency <= 2` or `deviceMemory <= 2`), viewport `< 768px`, or explicit `Reduce effects` toggle.
- **Static Mode Output:** Zero Lenis, zero Three/R3F chunk loaded, zero canvas mounted; renders 8 crisp vertical paper-and-ink SVG/DOM storyboard panels preserving every shot's illustration, copy, file revert trace, evidence ledger, and terminal slip.
- **WebGL Rendering & Material Contract:** Procedural thin box sheets (`<= 20` active meshes), extruded 5-node DAG blocks, cel/toon lighting with custom GLSL crosshatch shader + ~8fps time-stepped ink outline wobble + Shot 05 noise-threshold `uBleed` fragment shader. Adaptive DPR (`<= 1.75`) via `@react-three/drei` `PerformanceMonitor`; paused when tab hidden.
- **Budgets:** Initial route JS `< 350KB` gz (excluding lazy R3F chunk `< 600KB` gz); `CLS < 0.05`; static-first hero `LCP < 2.5s`; `60fps` laptop target.

---

## 3. Eight-Shot Storyboard Script & Sketches

---

### SHOT 01 — COLD OPEN (`100vh` | `p: 0.000 – 0.104`)
- **Nav anchor:** `#shot-01` (Overview)
- **Camera move:** `WIDE LOCK — ESTABLISH` (3/4 desk establishing shot, slow subtle mouse/idle drift only)
- **3D Pure Function (`p01 = 0..1`):** One pristine `#F4F1EA` cream paper sheet centered flat on the drafting plane; pen nib enters from upper-right margin and scribes the baseline frame border as `p01` advances `0 -> 0.5`.
- **Copy (HTML LCP, max 2 lines, visible above the fold at `1440×900`):**
  - **Headline (Instrument Serif, line-masked reveal):** `Checks its work. Undoes its mistakes.`
  - **Supporting sentence (IBM Plex Mono):** `APEX plans a task as a graph, snapshots before edits, and restores clean files on failure.`
  - **Margin note (handwriting):** `shot 01 — cold open`
  - **Controls (immediately visible, zero scroll):** `Run it locally` CTA (`#shot-08`, red hover dot), `Read the source` CTA (`https://github.com/Qambar-dev-0207/Apex`), copyable install strip: `git clone https://github.com/Qambar-dev-0207/Apex.git && cd Apex && pip install -r requirements.txt && python main.py --tui`

```
┌─ 01/08 ─────────────────────────────────────────────┐
│ ⌜  [APEX]      How it works  Models  Recovery ... ⌝ │
│                                                     │
│   Checks its work.                                  │
│   Undoes its mistakes.                              │
│                                                     │
│   APEX plans a task as a graph, snapshots           │
│   before edits, and restores clean files.           │
│   [Run it locally •] [Read the source]              │
│   [ $ git clone ... && python main.py --tui | Copy ]│
│                            ┌──────────────────┐     │
│                            │  / (pen nib)     │     │
│                            │  [BLANK SHEET]   │     │
│ ⌞                          └──────────────────┘   ⌟ │
│ SHOT 01/08 - COLD OPEN                 00:00:00 [8] │
└─────────────────────────────────────────────────────┘
```

---

### SHOT 02 — PLAN (`120vh` | `p: 0.104 – 0.229`)
- **Nav anchor:** `How it works` (`#shot-02`)
- **Camera move:** `TILT DOWN +32°` (camera tilts toward top-down overhead drafting view of the active sheet)
- **3D Pure Function (`p02 = 0..1`):** Pen nib traces 4 connecting splines across the sheet; `5` extruded paper-block DAG nodes extrude upward cleanly (`scale.y: 0 -> 1`) rendered in dashed pencil-grey outlines (`#525760`, unplanned → planned state).
- **Copy:**
  - **Headline:** `Every goal compiles into a dependency graph.`
  - **Supporting sentence:** `Five ordered nodes lock before a single byte on disk is touched.`
  - **Margin note:** `dashed pencil = planned / unverified`
  - **Metadata:** `DAG COMPILE // GEMINI-3.8-FLASH // 5 NODES`

```
┌─ 02/08 ─────────────────── ↗ TILT DOWN +32° ────────┐
│ ⌜                                                 ⌝ │
│   [ ]- - -[ ]- - -[ ]- - -[ ]- - -[ ]  <-- 3D Desk  │
│   N1      N2      N3      N4      N5                │
│                                                     │
│                                                     │
│                                                     │
│   Every goal compiles into a dependency graph.      │
│   Five ordered nodes lock before disk writes.       │
│ ⌞ * dashed pencil = planned                       ⌟ │
│ SHOT 02/08 - PLAN                      00:04:10 [8] │
└─────────────────────────────────────────────────────┘
```

---

### SHOT 03 — SNAPSHOT (`120vh` | `p: 0.229 – 0.354`)
- **Nav anchor:** `#shot-03`
- **Camera move:** `PUSH IN 2s` (tight close-up on the left edge of the paper stack as duplicate sheets peel and file backward)
- **3D Pure Function (`p03 = 0..1`):** Sheet clones lift at corner (`y + sin(p*π)*0.45`, gentle Z rotation), arc backward along a curved spline, and slot cleanly underneath as indexed stack layers `01`, `02`, `03`, `04` (solid ink stamp corners).
- **Copy:**
  - **Headline:** `Snapshot first, edit second.`
  - **Supporting sentence:** `AgentHarness copies touched files to backups/harness_<ts>/ before mutating disk.`
  - **Counter (tabular mono synced smoothly from `p03`):** `CHECKPOINT 01 .. 04`
  - **Margin note:** `shutil.copy2() pre-write guard`

```
┌─ 03/08 ─────────────────────── → PUSH IN 2s ────────┐
│ ⌜                                                 ⌝ │
│          ╭── peeling copy ──╮                       │
│         [ SHEET COPY ] ───► [ STACK: 01 | 02 | 03 ] │
│                                                     │
│   CHECKPOINT 04                                     │
│   Snapshot first, edit second.                      │
│   AgentHarness copies touched files to              │
│ ⌞ backups/harness_<ts>/ before mutating disk.     ⌟ │
│ SHOT 03/08 - SNAPSHOT                  00:09:16 [8] │
└─────────────────────────────────────────────────────┘
```

---

### SHOT 04 — RUN (`120vh` | `p: 0.354 – 0.479`)
- **Nav anchor:** `Models & Data` (`#shot-04`)
- **Camera move:** `TRACK RIGHT + LIFT` (side-on tracking move left-to-right across the 5-node desk topology)
- **3D Pure Function (`p04 = 0..1`):** Sequential node progression `N1 -> N4`. `LOCAL` nodes (`N1 reflex`, `N4 ast.parse`) ink black (`#111111`) remaining flush on the desk plane; `CLOUD` nodes (`N2 gemini-3.8-flash`, `N3 qwen/qwen3.8-27b`) levitate on thin taut ink tethers above the paper to visualize data leaving the machine. Strictly **two minimal 3D-tracked/HTML labels**: `LOCAL` (on desk) and `CLOUD` (above desk).
- **Copy:**
  - **Headline:** `Local execution on desk. Cloud calls tethered above.`
  - **Supporting sentence:** `Routing sends planning to Gemini and edits to Groq while keeping files and Chroma ONNX embeddings local.`
  - **Margin note:** `black solid = committed & verified`

```
┌─ 04/08 ──────────────── → TRACK RIGHT + LIFT ───────┐
│ ⌜                                                 ⌝ │
│              [CLOUD: N2]    [CLOUD: N3]             │
│                  │              │   (thin tethers)  │
│   ■ N1 ──────────┼──────────────┼────────── □ N4    │
│  [LOCAL]      (desk)         (desk)                 │
│                                                     │
│   Local execution on desk. Cloud calls tethered.    │
│   Gemini plans, Groq/Qwen edits; checkpoints stay   │
│ ⌞ local.       * black solid = committed          ⌟ │
│ SHOT 04/08 - RUN                       00:14:20 [8] │
└─────────────────────────────────────────────────────┘
```

---

### SHOT 05 — FAILURE (`80vh` | `p: 0.479 – 0.5625`)
- **Nav anchor:** `#shot-05`
- **Camera move:** `SMASH CUT (2F SHAKE)` (punch-in onto `N4` + sharp 2-frame deterministic camera impulse keyed to `p05 ∈ [0.0, 0.14]`, then locked dead still)
- **3D Pure Function (`p05 = 0..1`):** `N4` (`ast.parse`) fails verification. Letterbox black ink bars animate cleanly to `2.39:1` aspect matte (`top/bottom 12%`). Fragment shader uniform `uBleed = smoothstep(0.15, 0.9, p05)` expands organic Voronoi/Simplex noise-threshold red ink (`#B91C2E`) bleeding radially from `N4` across the active top sheet. **This (plus Shot 06 tearing) is the only filled red area on the entire site.**
- **Copy:**
  - **Headline:** `Verification fails. Commit blocked.`
  - **Supporting sentence:** `AgentHarness._verify() catches SyntaxError and locks done() before bad code lands.`
  - **Margin note (red pen):** `EXIT BLOCKED // _last_verify_failed=True`

```
┌─ 05/08 ═════════════════════════════════════════════┐
│ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ 2.39:1 LETTERBOX ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │
│ ⌜                                                 ⌝ │
│                 ╭─────────────╮                     │
│                (  RED INK BLEED )  <-- uBleed       │
│                 ╰─────✕ N4 ───╯                     │
│                                                     │
│   Verification fails. Commit blocked.               │
│   _verify() catches SyntaxError and locks done().   │
│ ⌞              * EXIT BLOCKED                     ⌟ │
│ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ │
│ SHOT 05/08 - FAILURE                   00:19:04 [8] │
└─────────────────────────────────────────────────────┘
```

---

### SHOT 06 — REWIND (`200vh` — Signature Moment | `p: 0.5625 – 0.771`)
- **Nav anchor:** `Recovery` (`#shot-06`)
- **Camera move:** `DOLLY BACK 3s` (slow, weighty `maath`-damped pull-back through the vertical paper stack)
- **3D Pure Function (`p06 = 0..1`, completely reversible back-and-forth):**
  - `0.00 -> 0.40`: Letterbox opens back to full paper; red-stained top sheet curls, tears cleanly along its perforated top margin, and drops below the viewport floor (`y -= 4.2`, slight tumble).
  - `0.40 -> 0.75`: Clean snapshot sheet (`SNAP 03`) rises smoothly up out of the lower stack into the primary desk slot; mono file diff lines revert line-by-line via pure `floor(progress * lineCount)` index (`SyntaxError -> shutil.copy2() -> return a + b`).
  - `0.75 -> 1.00`: Clean sheet inks solid black (`COMMITTED`), closing the verified state. Scrolling *up* reverses every frame — sheet returns, tears un-rip, red ink stays present.
- **Copy:**
  - **Headline:** `Scrub backward to restore the last clean file.`
  - **Supporting sentence:** `Untouched files never move; tracked mutations rewind cleanly via shutil.copy2().`
  - **Mono revert stream (HTML synced to `p06`):**
    1. `src/calc.py         [SyntaxError line 2 — REJECTED]`
    2. `backups/harness_ts/ [RESTORING SNAPSHOT]`
    3. `src/calc.py         [return a + b — RESTORED]`
    4. `AgentHarness.done() [PASS]`
  - **Caveat line:** `Rollback restores tracked workspace files only; external network/API side effects remain outside snapshot scope.`

```
┌─ 06/08 ────────────────── ↙ DOLLY BACK 3s ──────────┐
│ ⌜                                                 ⌝ │
│         ┌───────────────────┐                       │
│         │  [SNAP 03 CLEAN]  │ ▲ rising to desk      │
│         └───────────────────┘                       │
│                   ╲                                 │
│                    ╲ [RED SHEET TEARS & DROPS OUT]  │
│                                                     │
│   Scrub backward to restore the last clean file.    │
│   > backups/harness_ts/ -> src/calc.py [RESTORED]   │
│ ⌞ * filesystem rollback only (no API undo)        ⌟ │
│ SHOT 06/08 - REWIND                    00:26:12 [8] │
└─────────────────────────────────────────────────────┘
```

---

### SHOT 07 — EVIDENCE (`120vh` | `p: 0.771 – 0.896`)
- **Nav anchor:** `Evidence` (`#shot-07`)
- **Camera move:** `OVERHEAD FAN OUT` (high drafting angle; archived stack fans out into 5 evenly spaced notebook sheets)
- **3D Pure Function (`p07 = 0..1`):** `5` archive sheets fan smoothly from `(0, 0, 0)` stack into a semi-circular arc (`angle: -24°..+24°`), each holding an inked metric glyph stamp matched directly to 1 of 5 repo-verified rows below. Zero invented metrics or percentages.
- **Copy:**
  - **Headline:** `Self-authored tests and local timings on Windows 11.`
  - **Supporting sentence:** `Every measurement links to docs/EVALUATIONS.md and scratch/eval_results.json with sample size and caveats.`
  - **5 Single-Metric Notebook Strips (pure repo data, 1 per sheet):**
    1. `470 / 473 pytest` — 47 files (`10m 10s`), self-authored suite (`22/23` local `test_e2e_full_apex.py` re-run)
    2. `5 / 5 HumanEval-Lite` — 22 assertions, isolated Python subprocess subset (not full 164-task HumanEval)
    3. `1.0 Recall@3 / MRR` — ChromaDB 384-d ONNX (`n=5` synthetic queries, no external baseline)
    4. `5.75 ms AST lookup` — CodeCompass mean lookup (`668.80 ms` cold workspace build, `5–12%` size ratio)
    5. `0.003 ms reflex p95` — 250 local regex trials (`44.67 ms` cold mean; skips LLM on regex hits only)
  - **External link:** `docs/EVALUATIONS.md`

```
┌─ 07/08 ────────────────── ↑ OVERHEAD FAN OUT ───────┐
│ ⌜                                                 ⌝ │
│       [470/473]  [5/5]  [n=5 MRR]  [5.75ms] [3μs]   │
│         ╲         ╲        │        ╱        ╱      │
│          ────────── fanned lab sheets ────────────  │
│                                                     │
│   Self-authored tests and local timings.            │
│   Every metric states sample size and caveat.       │
│ ⌞ [View docs/EVALUATIONS.md]                      ⌟ │
│ SHOT 07/08 - EVIDENCE                  00:33:18 [8] │
└─────────────────────────────────────────────────────┘
```

---

### SHOT 08 — END CARD (`100vh` | `p: 0.896 – 1.000`)
- **Nav anchor:** `Get started` (`#shot-08`)
- **Camera move:** `SETTLE DESK — CREDITS` (camera glides back to calm overhead desk stillness; fanned sheets collapse into 1 crisp aligned ledger sheet)
- **3D Pure Function (`p08 = 0..1`):** The 5 fanned sheets smoothly coalesce (`angle -> 0`, `z -> stack`) into a single centered cream sheet on the drafting desk.
- **Copy (Terminal Slip + Film Credits Footer):**
  - **Headline:** `Run APEX locally.`
  - **Supporting sentence:** `Requires Python 3.10+ (tested Python 3.13 / Windows 11); Redis is optional with local JSON fallback.`
  - **Taped Terminal Slip (`Clone` / `Install` / `Run --tui` tabs + `Copy` button):**
    - Tab 1 (`Clone`): `git clone https://github.com/Qambar-dev-0207/Apex.git && cd Apex`
    - Tab 2 (`Install`): `pip install -r requirements.txt`
    - Tab 3 (`Run --tui`): `python main.py --tui` / `APEX_SOVEREIGN=1 python main.py --tui`
  - **Links:** `GitHub Repository`, `README.md`, `ARCHITECTURE.md`, `EVALUATIONS.md`
  - **Film-Credit Footer:**
    - `DIRECTED & BUILT BY` **Mohammed Qambar Syed** · `RUNTIME` **Python 3.10+** · `LICENSE` **MIT** · `SOURCE` **github.com/Qambar-dev-0207/Apex**

```
┌─ 08/08 ────────────────── ◎ SETTLE DESK ────────────┐
│ ⌜                                                 ⌝ │
│   Run APEX locally.                                 │
│   Requires Python 3.10+; Redis optional.            │
│                                                     │
│   ┌─ ▓ [Clone] [Install] [Run --tui] ▓ ──────────┐  │
│   │ $ git clone https://github.com/... [Copy]    │  │
│   └──────────────────────────────────────────────┘  │
│   [Run locally •]  [README]  [EVALUATIONS]          │
│                                                     │
│ ⌞ DIRECTED BY Mohammed Qambar Syed · MIT · 3.10+  ⌟ │
│ SHOT 08/08 - END CARD                  00:40:00 [8] │
└─────────────────────────────────────────────────────┘
```

---

## 4. Verification & Sign-Off Gates per Phase
- **Phase 1:** Scroll engine (`lenis` + `gsap`), `shots.ts` progress ref, HUD (`SHOT XX/08`, timecode, top pen line, 8-dot filmstrip), crop-marked frames, grey placeholder 3D blocks, `lucide` / nav jumps. Verify bidirectional scroll scrubbing, filmstrip jump-to-shot, keyboard scrolling (`Space`, `PageDown`, `Arrows`, `Home`, `End`), zero scroll-jacking.
- **Phase 2:** Build procedural R3F `CheckpointStack` shot by shot (01 → 08, Shot 06 last) behind `?debug=1` progress scrubber.
- **Phase 3:** Custom GLSL ballpoint hatching & ~8fps outline wobble material, Shot 05 noise-threshold `uBleed` shader, `maath` camera damping, pen-nib desktop cursor + opt-in Web Audio pen-scratch synth.
- **Phase 4:** Automatic static 8-panel SVG storyboard fallback + manual `Reduce effects` toggle, `axe-core` WCAG AA audit, production build (`npm run build --webpack`), bundle measurements (`<350KB` gz initial / `<600KB` gz 3D), real FPS + Lighthouse fallback audit, and screenshots at all 8 shots (desktop + mobile).
