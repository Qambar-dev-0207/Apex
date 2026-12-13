# APEX Landing Page — Audit & Redesign Plan

> Written before rebuilding `Landing/src/` to enforce frozen swarm files, verified repo claims, WCAG 2.2 AA (7:1 body text), and zero ban-list patterns.

---

## 1. Stack & Baseline Audit

- **Framework & Host**: Next.js 16.2.9 (`App Router`, `next build --webpack`), React 19.2.4, Tailwind CSS v4 (`@tailwindcss/postcss`), `motion` 12.43.0, `lucide-react` 1.27.0, `three` 0.186.1. Deployed on Vercel (`https://apex-livid-six.vercel.app`), source repo `https://github.com/Qambar-dev-0207/Apex`.
- **Baseline screenshots captured**: `360px`, `768px`, `1280px`, `1728px` (stored in session artifact scratch `baseline/`).
- **Baseline defects observed**:
  - Current `HEAD` uses near-black (`#0A0B0D`) + burnt orange (`#FF5A26`) + broadsheet `1px` cell borders everywhere + middle-dot eyebrows (`01 · ...`) + `→` on buttons + mono micro-labels outside terminal blocks.
  - Hero lacks `AtmosphericParticles` (which was present in commit `8c156d5`).
  - `SpatialGraphSection` loads Three.js (~160KB+ gzipped) below the fold.
  - Fonts currently only `Inter` and `JetBrains_Mono` (missing `Archivo` variable width + `Source Serif 4`).
  - Model strings and rollback descriptions need strict reconciliation against `src/` (`fast_path.py` uses `openai/gpt-oss-20b`, `mimo_path.py` defaults to `qwen/qwen3.8-27b` via Groq unless `USE_XIAOMI_MIMO=1`, `harness.rollback()` uses `shutil.copy2` rather than runtime SHA-256 verification).

---

## 2. Swarm / Canvas / WebGL Inventory (Frozen)

Grep across `Landing/src/` for `canvas`, `WebGL`, `particles`, `boids`, `swarm`, `three`:

| File | Type | Importers | Status |
|---|---|---|---|
| `Landing/src/components/AtmosphericParticles.tsx` | 2D `<canvas>` 28-particle drift field | Re-mounted in `HeroSection.tsx` (was imported in `8c156d5`) | **FROZEN** (`0` diff vs `8c156d5` & `HEAD`; gated on `prefers-reduced-motion` at mount) |
| `Landing/src/components/SpatialGraphSection.tsx` | Three.js WebGL 3D topology & swarm DAG | Currently `page.tsx` (`dynamic`) | **FROZEN** (`0` diff vs `HEAD`; unmounted from `page.tsx` per Delete rule) |
| `Landing/src/components/BenchmarkRadar3D.tsx` | Three.js WebGL 3D radar | Currently `EvalsSection.tsx` | **FROZEN** (`0` diff vs `HEAD`; unmounted from `EvalsSection.tsx`) |
| `Landing/src/components/CanvasBackground.tsx` | 2D `<canvas>` particle mesh | None | **FROZEN** (`0` diff) |
| `Landing/src/components/IntelligenceCore.tsx` | Three.js 3D sphere/lattice | `ScrollStory.tsx` (unused) | **FROZEN** (`0` diff) |
| `Landing/src/components/OrchestratorVisualizer.tsx` | 2D `<canvas>` node visualizer | `DarkShowcase.tsx` (unused) | **FROZEN** (`0` diff) |

---

## 3. Claim Verification Ledger (Repo-Grounded)

| Claim / Topic | Verification in `src/` & `docs/` | Action on Landing Page |
|---|---|---|
| **Install command** | `README.md` lines 330–372: `git clone https://github.com/Qambar-dev-0207/Apex.git`, `pip install -r requirements.txt`, `python main.py` (or `python main.py --tui`) | Use exact repo URL `Qambar-dev-0207/Apex.git` and `python main.py --tui` |
| **Planner model (`gemini-3.8-flash`)** | Configured verbatim in `src/models/thinking_path.py:216`, `src/routers/router.py:42`, `src/tools/vision.py:54`, `src/services/validation.py:12` | Quote exact configured string `gemini-3.8-flash` and flag in audit as custom config string |
| **Fast-path model** | `src/models/fast_path.py:14`: `openai/gpt-oss-20b` on Groq (`FALLBACK_MODELS`: `qwen/qwen3.8-27b`, `openai/gpt-oss-120b`), NOT `llama-3.1-8b` | Replace outdated `llama-3.1-8b` with `openai/gpt-oss-20b` |
| **Coding brain** | `src/models/mimo_path.py:31,77`: defaults to `qwen/qwen3.8-27b` via Groq (`MimoClient`), switches to `mimo-v2.5-pro` when `USE_XIAOMI_MIMO=1` | State exact default (`qwen/qwen3.8-27b` via Groq; optional `mimo-v2.5-pro` when `USE_XIAOMI_MIMO=1`) |
| **Local / offline mode** | `src/models/local_path.py:11,35-37`: `OllamaClient` (`qwen2.5-coder:latest`, `nomic-embed-text:latest`, `llava:latest`) when `APEX_SOVEREIGN=1` or `APEX_LOCAL=1` | Document `APEX_SOVEREIGN=1` / `APEX_LOCAL=1` flag and note smaller local models may produce weaker DAG plans; drop marketing word "sovereign" from prose |
| **24 layers** | `src/ui/layers.py:38-70` defines canonical `APEX_LAYERS` (24 `LayerSpec` cells across 4 tiers: `Cognition`, `Persistence`, `Execution`, `Sensory & Evo`; note `README.md` lists 25 rows omitting `L5` and adding `L5B`, `L10B`) | Show the 4 tiers + dense 24-row table straight from `APEX_LAYERS` (layer ID, job, real `src/` module path) |
| **Embeddings (`D=1536`)** | **FALSE**: `src/services/memory.py:50` uses `chromadb.utils.embedding_functions.DefaultEmbeddingFunction()` (`all-MiniLM-L6-v2`, 384-dim local ONNX) | Cut `D=1536`; state `all-MiniLM-L6-v2 (384-d local ONNX)` |
| **Zero vendor lock-in** | Overclaimed: `thinking_path.py`, `validation.py`, `vision.py` default to Gemini; `MimoClient` / `GroqClient` support fallbacks & Ollama | Cut `"zero vendor lock-in"`; state multi-provider routing + local Ollama fallback |
| **0.003 ms headline & bare 100%** | `scratch/eval_results.json`: `reflex_regex_fastpath` `p95_ms: 0.003` (mean cold `44.674 ms`, max `11,166.47 ms`, `n=250` regex trials); `coding_benchmark` `5/5` (`22` assertions); `semantic_memory` `Recall@3=1.0`, `MRR=1.0` (`n=5` queries); `tests/test_e2e_full_apex.py` currently `22 passed, 1 failed` (`test_mimo_client_construction` expects `mimo-v2.5-pro` vs `qwen/qwen3.8-27b`); `EVALUATIONS.md` reports `470/473` pytest | Drop `0.003 ms` headline and all bare `100%` scores; report exact `n`, method, host (`Python 3.13 / Windows 11`), and caveats in the Evidence table |
| **Prevents hallucinated errors** | Overclaimed: `AgentHarness._verify()` (`src/core/harness.py:693`) runs deterministic Python `ast.parse`, `json.load`, and project tests; `CodeValidator` (`src/services/validation.py`) uses `gemini-3.8-flash` to write `unittest` scripts; `ThinkPartner`/`GeniusMode` uses LLM critique; `harness.rollback()` restores files via `shutil.copy2` from `backups/harness_<ts>/` | Qualify explicitly: rollback restores local files from detected failures only; external API/shell side effects are not rolled back |

---

## 4. Design Tokens & Contrast Verification

- **Surfaces**: Paper `#EDF0F3`, Ink `#0C1424` (surface alternation carries meaning: Paper = specification / what APEX is; Ink = live system running).
- **Text**: Ink `#0C1424` on Paper (`16.09:1`), Paper `#EDF0F3` on Ink (`16.09:1`), Slate `#5B6678` on Paper (`5.08:1`, secondary only; `#434E60` `7.35:1` for high-contrast small secondary text), Light-slate `#A8B4C7` on Ink (`8.78:1`, secondary on Ink).
- **Accents**: Signal `#2F3CFF` on Paper (`5.72:1`; button `#2F3CFF` fill + `#FFFFFF` text `6.54:1`), Signal-on-ink `#8D96FF` on Ink (`6.96:1`; `#99A1FF` `7.82:1` if used for small text), Checkpoint `#F2A900` (`9.16:1` on Ink; rollback/restore moments only). Terminal pass `#3DDC97` (`11.10:1` on Ink) and fail `#FF7A85` (`7.10:1` on Ink) strictly inside terminal output.
- **Mascot palette check**: Real sprite (`src/ui/theme.py` + `apex-mascot-hero.png`): chassis `#D7C6B2` / `#CBB9A3`, visor `#141820` / `#303C4C`, amber eyes `#F5A524` / `#E5CB5A`. Signal `#2F3CFF` / `#8D96FF` pairs cleanly as a cool cobalt complement to the mascot's warm sand/amber without clashing.
- **Typography**: `Archivo` variable (`axes: wdth`, condensed display headlines + UI), `Source Serif 4` (body prose, `line-height: 1.6`, `max-width: 68ch`), `IBM Plex Mono` (exclusively inside terminal windows and code/command blocks).
- **Grid & Radii**: 12 cols desktop (`max-w-[1440px]`, `24px` gutters, `64px` margins), 8 tablet, 4 mobile, `8px` baseline. Structural cells `0px` radius, controls `6px`, terminal window `12px`. Zero shadows, zero gradients, zero blur.

---

## 5. Three ASCII Wireframe Alternatives

### Option A: Centered Hero + Card Grid (Rejected)
```
[ Header ]
[   Centered Headline + Mascot   ]
[   3x2 Rounded Feature Cards    ]
```
*Ban-list failure*: Identical rounded cards, centered stack, no alternation between spec and runtime.

### Option B: Split 50/50 Dark Page Throughout (Rejected)
```
[ Header ]
[ Hero 6/6 ]
[ Terminal 6/6 ]
[ Models 6/6 ]
```
*Failure*: Loses Paper/Ink conceptual alternation, compresses headline width below `clamp(56px, 9vw, 144px)`, repeats identical 50/50 rhythm.

### Option C: Alternating Paper/Ink Editorial Engineering Grid (Selected)
```
+-------------------------------------------------------------------+
| Header (Paper, sticky, solid, hairline bottom)                    |
| Cols 1-3: APEX         Cols 5-10: 5 nav links      Cols 11-12: GH |
+-------------------------------------------------------------------+
| Hero (Ink, min 100svh, frozen AtmosphericParticles bg)            |
|                                                                   |
| Cols 1-8 (bottom-left, Ink plate):    Cols 9-12 (last baseline):  |
| An agent framework that               1-sentence definition       |
| checks its work and                   $ git clone ...             |
| undoes its mistakes.                  [Run it locally] [Read...]  |
+-------------------------------------------------------------------+
| Watch a task run (Paper)                                          |
| Cols 1-4 (sticky): Heading + 2 sents | Cols 5-12: Ink Terminal +  |
|                                      | Pixel Mascot + Inline SVG  |
|                                      | Task Graph                 |
+-------------------------------------------------------------------+
| How it works (Paper): 5 equal columns + drawn line (1..5)         |
+-------------------------------------------------------------------+
| Architecture (Paper): Cols 1-4 intro | Cols 5-12 4 Tier rows +    |
|                                      | Dense 24-layer table       |
+-------------------------------------------------------------------+
| Models and data (Ink): 12-col matrix + Local-only callout         |
+-------------------------------------------------------------------+
| Memory (Paper): 6/6 Working memory vs Persistent retrieval + SVG  |
+-------------------------------------------------------------------+
| Recovery (Ink): Flagship SVG Checkpoint Ledger + Replay button    |
+-------------------------------------------------------------------+
| Evidence (Paper): 12-col table + Method / Sample / Host / Caveat  |
+-------------------------------------------------------------------+
| Get started (Ink): Cols 1-5 Prereqs | Cols 7-12 Copyable steps    |
+-------------------------------------------------------------------+
| Footer (Paper): Repo · MIT · Mohammed Qambar Syed                 |
+-------------------------------------------------------------------+
```

**Ban-List Self-Check on Option C**:
- Cream + terracotta? No (`#F7F4EC` archival rag paper + `#12151C` carbon ink + `#1B3B7B` Prussian pen blue).
- Near-black + acid? No.
- Broadsheet hairlines everywhere? No (hairlines only separate or group content).
- Identical rounded cards / hover-lift / fade-up on every section? No.
- Tracked ALL-CAPS eyebrows / middle-dot meta strings / `WORD — fragment` / `→` on buttons / mono micro-labels outside terminal? Removed completely.
- Gradient washes, glows, glassmorphism, shadows? Zero.
- Single accented word in headline? Removed.
- Banned words (`sovereign`, `manifold`, `latent`, `threshold`, `arbitrage`)? Zero occurrences in copy.

---

## 6. Pen Typography & Ink-and-Paper Specification

- **Surfaces**: Archival Rag Paper `#F7F4EC` (secondary ruled table/band surface `#EFECE2`) and Carbon Fountain-Pen Ink `#12151C` (inset terminal surface `#0D1016`).
- **Ink Palette & Contrast (all body/UI pairs >= 7.38:1)**:
  - `#12151C` on `#F7F4EC`: `16.62:1`
  - `#F7F4EC` on `#12151C`: `16.62:1`
  - `#3C4048` (Strong Slate) on `#F7F4EC`: `9.46:1`
  - `#B4BBC7` (Light Slate) on `#12151C`: `9.46:1`
  - `#1B3B7B` (Prussian Pen Blue) on `#F7F4EC`: `9.76:1` (`#F7F4EC` on `#1B3B7B`: `9.76:1`)
  - `#9CB6FF` (Pen Blue on Ink) on `#12151C`: `9.17:1`
  - `#F2A900` (Nib Gold checkpoint) on `#12151C`: `9.09:1` (`#12151C` on `#F2A900`: `9.09:1`)
  - `#52D18E` (Pass on Ink): `9.45:1`; `#FF8A80` (Fail on Ink): `8.00:1`
- **Pen Typography**:
  - `Newsreader` (variable `opsz` + `wght`, normal & italic) for high-contrast calligraphic/editorial headlines and wordmark.
  - `Source Serif 4` (variable `opsz` + `wght`, `line-height: 1.6`, `max-width: 68ch`) for prose and descriptions.
  - `IBM Plex Sans` (`wght` variable) for controls, navigation, and `tabular-nums` spec tables.
  - `IBM Plex Mono` strictly inside terminal windows and copyable command blocks.
