# APEX Diorama Concept (`BRANCH: apex-diorama`)

**Scope**: Shots 02–06 only (`PLAN`, `SNAPSHOT`, `RUN`, `FAILURE`, `REWIND`). Shots 01, 07, 08, HUD layout, loader, ink-type pipeline, pen engine core, camera-lock rules, and copy meaning remain untouched.

**Viewer Goal**: After scrolling through Shots 02–06, a cold viewer can accurately summarize APEX in one sentence:
> *"APEX breaks a goal into steps, snapshots my files before each edit, runs steps on local or cloud models, verifies each result, and rolls my files back if a step fails."*

---

## 1. APEX Definition (Quoted Verbatim from Repo)

- **`README.md` (lines 21–23)**:
  > "**APEX** is a next-generation personal artificial intelligence operating system engineered for **cognitive supremacy, local sovereignty, speculative prefetching, multi-agent swarms, and self-evolving capability loops**."
  > "APEX operates on a **24-layer recursive intelligence fabric**. It layers smart routing under a strict **'Fast Path Always Wins'** law: simple commands execute deterministically in single-digit milliseconds via local AST indices and regex tables, while ambiguous, high-entropy goals dynamically engage multi-model DAG planners, speculative prefetch buses, and sandboxed autonomous agent loops."

- **`architecture.md` (line 7)**:
  > "APEX layers smart routing under a 'fast path always wins' rule. Simple prompts execute in ms via regex/cache; only ambiguous or multi-step goals reach the full Gemini DAG planner. Every layer ships with a fallback so degradation is graceful, not fatal."

- **`src/core/harness.py` (`AgentHarness` docstring, lines 2–9)**:
  > "`AgentHarness` — autonomous code-editing loop for APEX.
  > • Hot model swap (`MiMo` / `Gemini` / `Groq`) — agentic loop is model-agnostic.
  > • Atomic `multi_edit` (single transactional patch with auto-rollback).
  > • Per-step diff preview before any write.
  > • Auto-snapshot of touched files to `backups/` on first write."

- **Landing Shot 01 (`Landing/src/lib/shots.ts`, lines 91–93)**:
  > "Checks its work. Undoes its mistakes. / APEX plans a task as a graph, snapshots before edits, and restores clean files on failure."

---

## 2. Repo Component → 3D Diorama Mapping

| Real Repo Component & Source Path | Exists? | Diorama 3D Object | Layer | Shot(s) | Label Text | Status |
|---|---|---|---|---|---|---|
| **DAG Planner** (`ExecutionPlan`, `TaskStep` in `src/core/models.py`; `src/models/thinking_path.py`) | Yes | **PLAN SHEET** (translucent tracing paper) + **5 STEP BLOCKS** (`1.0 × 0.7 × 0.4` paper-craft tiles with fold lines, tape edge, peg/socket connectors, physical dependency cords, pushpins) | `PLAN` | 02–06 | `1. Inspect`, `2. Plan DAG`, `3. Edit file`, `4. Verify`, `5. Run checks`, `disk untouched` | **Core** |
| **AgentHarness Loop** (`AgentHarness` in `src/core/harness.py:596`; `_dispatch` 35 tool schemas) | Yes | **HARNESS LANE** (desk conveyor/track with hand-lettered station signposts) | `LINE` | 03–06 | `SNAPSHOT`, `RUN`, `VERIFY`, `RESTORE` | **Core** |
| **Pre-Write Snapshot Backup** (`AgentHarness._snapshot()` in `src/core/harness.py:667,791-803` → `backups/harness_<ts>/`) | Yes | **BACKUPS DRAWER** (slotted cardboard box with index tabs `01`–`04`) + tied manila luggage **SNAPSHOT TAGS** + duplicated clean **FILE TILE** stored inside (`frozen inkClampT`) | `DISK` | 03–06 | `backups/harness_ts/`, `SNAP 01`, `SNAP 02`, `SNAP 03` (tabs `01`–`04`) | **Core** |
| **Multi-Provider Local / Cloud Routing** (`SmartRouter` in `src/routers/router.py:195`; `AgentHarness._select_brain()` in `src/core/harness.py:672`; `OllamaClient` in `src/models/local_path.py`; `GroqClient`/`Gemini 3.8 Flash`/`Qwen 3.8 27B`) | Yes | **MODEL BADGE & TETHER**: `LOCAL` = block seated directly on flat base plate with contact shadow; `CLOUD` = block lifted on 3 fine hair strings suspended from a hand-cut paper cloud | `LINE` | 02, 04–06 | `local`, `cloud` | **Core** |
| **Self-Verification & Done-Rejection Guard** (`AgentHarness._verify()` AST/JSON/pytest check & `_last_verify_failed` gate on `done()` in `src/core/harness.py:693-760,1583-1600`, tested in `tests/test_harness_self_verification.py`) | Yes | **VERIFY GATE** (hand-drawn paper arch with pivoted barrier arm + tick/X/stamp plates) | `LINE` | 04–06 | `VERIFY`, `REJECTED` | **Core** |
| **Snapshot Rollback** (`AgentHarness.rollback()` via `shutil.copy2(backup, abs_path)` in `src/core/harness.py:1699-1714`) | Yes | **FILE TILE** (`src/calc.py`) on the desk + extracted **COPY TILE** arcing from drawer tab `03` along a dashed ink curve back onto the desk (original stays in drawer: `copy2` copies, never moves) + Block 4 re-extruding from pencil ghost | `DISK` / `LINE` | 03–06 | `src/calc.py`, `shutil.copy2()`, `RESTORED` | **Core** |
| **External Non-Filesystem Side Effects** (`MCPClient`, `ApiConnectorTool`, `REWIND_SCOPE_LINE` in `Landing/src/lib/rewind.ts:10-11`) | Yes | **EXTERNAL SLIP** (small sealed paper envelope anchored at desk edge, untouched by drawer rewind) | `DISK` (edge) | 05–06 | `external API call`, `NOT SNAPSHOTTED` | **Core** |
| **Reflex Pre-LLM Router** (`Reflex` in `src/core/reflex.py:236`, tested in `tests/test_reflex.py` & `tests/test_e2e_full_apex.py`) | Yes | **REFLEX BRIDGE** (short bypass spur track on `LINE` where Step `1. Inspect` skips the cloud station) | `LINE` | 04 | `reflex` | **[OPTIONAL]** — include only if approved; adds 1 extra object/label on Shot 04 |
| **ChromaDB Long-Term Memory** (`ChromaManager` in `src/services/memory.py:159`, `data/chroma/`) | Yes | Memory shelf card stack | — | — | — | **[CUT]** — outside Shots 02–06 sentence; handled by Landing `Memory` / `Evidence` sections |
| **CodeCompass AST Index** (`CodeCompass` in `src/services/code_compass.py:10`, `.apex/code_compass.json`) | Yes | Symbol index lookup sheet | — | — | — | **[CUT]** — keeps Shots 02–06 focused on ≤ 6 simultaneous labels |

---

## 3. Demo Task Replayed by the Diorama (`src/calc.py` Verification Check)

### What Exists Verifiably in the Repo vs Landing
1. **Python Self-Verification Test (`tests/test_harness_self_verification.py`)**:
   - Line 22 (`good.py`, valid baseline passing `ast.parse` in `_verify()`):
     ```python
     def add(a, b):
         return a + b
     ```
   - Line 31 (`bad.py`, broken syntax failing `_verify()` with `SyntaxError` and setting `self._last_verify_failed = True`):
     ```python
     def broken(:
         pass
     ```
   - Line 51 (`broken_mod.py`, triggers `DONE REJECTED` when `done()` is called with broken syntax).
2. **Harness Self-Evolution Ledger Test (`tests/test_harness2_upgrades.py`)**:
   - Line 197–205 (`scripts/calc.py`, semantic bug fix rather than a syntax error):
     - Before: `def total(xs):\n    return sum(x for x in xs if x > 0)\n`
     - After: `def total(xs):\n    return sum(xs)\n`
3. **Existing Landing Copy (`Landing/src/lib/rewind.ts` & `Landing/src/lib/runTapeMachine.ts`)**:
   - Uses `src/calc.py` as the single tracked filename, `"def add(a, b): return a + b"` as the clean code (`test_harness_self_verification.py` line 22), `"SyntaxError line 2"` as the verification failure caption, and the 5-step plan (`1. Inspect`, `2. Plan DAG`, `3. Edit file`, `4. Verify`, `5. Run checks`).

### File Tile Presentation (Zero Fabricated Failure Code)
Per the **FILE TILE** rule (*"If the repo lacks the failing text, strike through the line in red instead of fabricating code"*), because `tests/` does not contain a broken two-line `src/calc.py` snippet with a literal `SyntaxError` on line 2 (the repo's `bad.py` fixture fails on line 1, and `good.py` is clean `add(a, b)`):

- **Before / Baseline (`Shot 02–03` pristine on disk, snapshot stored in `backups/harness_ts/` slot `03`)**:
  ```python
  # src/calc.py
  def add(a, b):
      return a + b
  ```
- **During Edit & Verify Pass Beats (`Shot 04` steps 1–3)**:
  Pen strokes ink cleanly onto the tracked lines on `src/calc.py` without syntax errors; steps 1–3 clear `VERIFY` cleanly.
- **During Failure (`Shot 05` / Shot `06` s = 0)**:
  Instead of inventing synthetic broken Python code for line 2, **line 2 (`    return a + b`) is struck through in jagged red pen** with the repo-sourced failure marker `SyntaxError line 2` (matching `rewind.ts` / `REVERT_LINES[0]`). `AgentHarness._verify()` sets `_last_verify_failed = True`, the `VERIFY` barrier slams shut, a red `X` appears, and the `REJECTED` stamp bounces on `AgentHarness.done()`.
- **After Rollback (`Shot 06` Rewind)**:
  The damaged `src/calc.py` tile tears out / drops off; a copy of clean snapshot `03` (`def add(a, b):` / `    return a + b`) arcs out of `backups/harness_ts/` along the dashed `"shutil.copy2()"` trajectory onto the desk while the original `03` stays inside the drawer; Block 4 re-extrudes from its pencil ghost, the gate lifts with a black ink tick, and the DOM `REVERT_LINES` table highlights in sync. Meanwhile `"external API call"` (`"NOT SNAPSHOTTED"`) stays completely unchanged.

---

## 4. World Architecture & Beat Map (Pure Function `world(progress)`)

One persistent Three.js group/scene (`DioramaScene3D`) spans Shots 02–06 (`p ∈ [0.104, 0.750]`): **no scene swaps**, all identities persist (`blocks[0..4]`, `planSheet`, `harnessLane`, `verifyGate`, `fileTile`, `copyTile`, `backupsDrawer`, `cloudCutout`, `externalSlip`), scrubbing cleanly forward and backward.

- **Three Vertical Physical Layers**:
  1. **PLAN (`y ≈ +0.95` → settles to `+0.55`)**: Translucent tracing paper (`PLAN SHEET`) floating above the desk while `"disk untouched"` holds.
  2. **LINE (`y ≈ +0.18`)**: `HARNESS LANE` with `SNAPSHOT` → `RUN` → `VERIFY` → `RESTORE` return track and pivoted `VERIFY GATE` arch; `LOCAL` blocks ride grounded on flat base plates, `CLOUD` blocks (`2. Plan DAG`, `3. Edit file`) lift on 3 fine hair strings beneath the paper `cloud` prop.
  3. **DISK (`y ≈ 0.00`)**: Desk-level `FILE TILE` (`src/calc.py`), slotted `BACKUPS DRAWER` (`backups/harness_ts/`, tabs `01`–`04`), and desk-edge `EXTERNAL SLIP` (`external API call // NOT SNAPSHOTTED`).

- **Shot 02 `PLAN` — Anatomy Beat First**:
  - Opens close on **Block 1 (`1. Inspect`)**: explodes vertically into **4 labeled layers** with pen leader lines (`STEP`, `MODEL local`, `SNAPSHOT`, `VERIFY` — **4 labels max**), then reassembles cleanly; blocks `2–5` fold up from dashed pencil footprints in dependency order (`outputs → inputs`), physical cords clip into sockets, and pushpins lock them to the floating `PLAN SHEET` while the `FILE TILE` below remains untouched.
- **Shot 03 `SNAPSHOT`**:
  - Each block receives its tied manila luggage tag (`SNAP 01`–`03`) which slides into `backups/harness_ts/` (drawer tab highlights `01`..`04` in sync with HUD `CKPT`), duplicating a clean copy of `src/calc.py` inside the drawer with frozen `inkClampT`.
- **Shot 04 `RUN`**:
  - Blocks traverse the lane: `LOCAL` (`1. Inspect`, `4. Verify`, `5. Run checks`) stay flat-grounded; `CLOUD` (`2. Plan DAG`, `3. Edit file`) rise slightly suspended from the cut-paper cloud on 3 hair strings; pen inks `src/calc.py`; steps `1..3` clear `VERIFY` (gate lifts, black ink tick stamp, blocks fill solid ink).
- **Shot 05 `FAILURE` (smash cut)**:
  - Block 4 (`4. Verify`) strikes line 2 of `src/calc.py` in jagged red ink (`SyntaxError line 2`); gate slams shut, red `X` and `REJECTED` stamp trigger; Block 4 cracks with red bleed (`uBleed`); Block 5 (`5. Run checks`) stays dashed pencil grey. HUD displays `VERIFY FAILED`.
- **Shot 06 `REWIND`**:
  - Story clock reverses along the `RESTORE` return track: red ink bleed retracts, struck-through file scraps drop along seeded arcs; a copy of `SNAP 03` pulls out of `backups/harness_ts/` along a dashed arc labeled `shutil.copy2()` (original remains in slot `03`) and lands back on `DISK`; Block 4 re-extrudes from its pencil ghost; gate lifts + black tick; DOM revert table advances across rows `0..3`; `external API call` (`NOT SNAPSHOTTED`) stays untouched.

---

## 5. Final Exhaustive Label List (Hard Cap: ≤ 6 Visible Simultaneously)

Every label rendered in Shots 02–06 is pre-registered below and traces directly to the repo or existing Landing copy:

| Category | Exact Labels | Max Shown Together | Source Traceability |
|---|---|---|---|
| **Step Block Top Faces** | `1. Inspect`, `2. Plan DAG`, `3. Edit file`, `4. Verify`, `5. Run checks` | 5 (during graph/run view; never paired with full card text) | `Landing/src/lib/runTapeMachine.ts` (`TAPE_NODES`), `Landing/src/lib/rewind.ts` (`REWIND_NODE_LABELS`) |
| **Anatomy Beat Callouts** (Shot 02 opening only, disappears on reassembly) | `STEP`, `MODEL local`, `SNAPSHOT`, `VERIFY` | 4 | Core harness loop concepts (`ExecutionPlan` + `AgentHarness`) |
| **Plan Note** (Shot 02 only) | `disk untouched` | 1 | `Landing/src/lib/shots.ts` Shot 02 subline (*"before a single byte on disk is touched"*) |
| **Harness Lane Stations** (1–2 visible in active camera frustum per beat) | `SNAPSHOT`, `RUN`, `VERIFY`, `RESTORE` | 2–3 | Existing Landing copy (`shots.ts`, `runTapeMachine.ts`, `rewind.ts`) |
| **Model Routing Tape Badges** | `local`, `cloud` | 2 | `src/core/harness.py` (`_select_brain`), `src/routers/router.py` (`SmartRouter`) |
| **Snapshot Tags & Drawer** | `backups/harness_ts/`, `01`, `02`, `03`, `04`, `SNAP 01`, `SNAP 02`, `SNAP 03` | 3–4 | `src/core/harness.py:667` (`backups/harness_<ts>`), `runTapeMachine.ts` (`SNAP 01..03`), `rewind.ts` (`REWIND_TABS`) |
| **Tracked File Tile** | `src/calc.py`, `def add(a, b):`, `    return a + b`, `SyntaxError line 2` | 1–2 | `tests/test_harness_self_verification.py:22` + `Landing/src/lib/rewind.ts` (`REVERT_LINES`) |
| **Verify Gate & Rewind Arc** | `REJECTED`, `shutil.copy2()`, `RESTORED` | 1–2 | `src/core/harness.py:1588,1710`, `Landing/src/lib/rewind.ts` |
| **External Side-Effect Slip** | `external API call`, `NOT SNAPSHOTTED` | 2 | `Landing/src/lib/rewind.ts:34-35` |
| **Agent & Cobalt Harness Rig** (`harness-story`) | `AI agent`, `harness`, `APEX`, `plan`, `snapshot`, `verify`, `restore` | 6 | `README.md`, `docs/HARNESS.md`, `src/core/harness.py` (`AgentHarness`) |
| **Optional (awaiting approval)** | `reflex` | +1 (if Reflex Bridge approved) | `src/core/reflex.py` (`Reflex`) |

**Per-Frame Visibility Guarantee**: Across every camera position `p ∈ [0.104, 0.750]`, fade/cull schedules ensure **at most 6 text labels** are simultaneously active/legible in the viewport (`Anatomy: 4 → Plan: 5 steps + "disk untouched" → Snapshot: "SNAPSHOT" + "backups/harness_ts/" + active "SNAP 0N" → Run: active station + "local"/"cloud" + "src/calc.py" → Failure: "VERIFY" + "REJECTED" + "src/calc.py" + "SyntaxError line 2" → Rewind: "RESTORE" + "shutil.copy2()" + "backups/harness_ts/" + "NOT SNAPSHOTTED"`).
