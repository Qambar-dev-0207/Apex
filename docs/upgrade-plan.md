# APEX "Page Is The Proof" — Architecture & Upgrade Plan

## 1. Existing Stack Audit
- **Framework**: Next.js 16.2.9 App Router (`--webpack`, `inlineCss: true`), React 19.2.4, Tailwind CSS v4, `lucide-react`, `motion`.
- **Fonts**: `Bowlby One` (display), `Covered By Your Grace` (handwriting notes), `Space Mono` (mono UI labels/terminal), `IBM Plex Sans` (body).
- **Existing Tokens** (`globals.css`): `--paper: #EFEADB`, `--paper-grid: #C9CFD6`, `--ink: #111111`, `--ink-soft: #2A2A2A`, `--red-pen: #C9283A`, `--shadow-ink: 3px 3px 0 var(--ink)`. Extended with `--pencil: #4A4E57` (`6.97:1` on `--paper` for planned/pending text & dashed strokes).
- **Frozen Swarm**: `AtmosphericParticles.tsx` remains 100% untouched inside the compact hero black ink slab via `HeroSwarmGate.tsx`.

## 2. Core Functional Upgrades
1. **Shared Run-Tape State Machine (`runTapeMachine.ts`) + APEX Face (`ApexFace.tsx`)**: Drives both the hero Live Run Tape SVG diagram (6 nodes, 6 phases: Plan -> Snapshot -> Execute/Verify -> Failure -> Restore rewind -> Re-plan commit, plus `"BREAK A STEP"` interactive fault injector) and the 5-expression hand-drawn SVG mascot (`idle`, `thinking`, `verifying`, `failed`, `restored`).
2. **Hero (`1440x900` fit)**: Compact hero black slab (`<= 3` line display headline with red-pen scribble on `"undoes"`), subhead, CTAs, inline install block on left (`cols 1-5`); interactive Live Run Tape + APEX Face on right (`cols 6-12`).
3. **Scroll Progress Nav + Desktop Pen Cursor**: Sticky compact header with scroll-drawn pen progress line, dynamic active section red-pen circle, and optional pointer-fine desktop pen cursor.
4. **How It Works**: Sticky notebook page-turn sequence (`Plan`, `Run`, `Verify`, `Restore`) with skip link, tab/step controls, handwritten margin notes, and peeking APEX Face.
5. **Models & Data**: Hand-drawn SVG routing diagram (`Task Node -> Router -> Local Ollama vs Cloud Models`) above the ruled routing table.
6. **Recovery Proof #2**: Interactive horizontal checkpoint tape scrubber (`<input type="range">` + preset steps) paired with a live reverting/re-applying file tree.
7. **Evidence & Get Started**: Numbered lab-notebook entry cards grounded strictly in `docs/EVALUATIONS.md` / `scratch/eval_results.json`, plus tabbed `Clone / Install / Run --tui` paper terminal with hand-drawn `"copied!"` tick and closing CTA arrow.
