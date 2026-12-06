# APEX Armory HUD v2 ("Mission Control")

The APEX Armory HUD is a full-screen, alternate-screen Textual + Rich cockpit interface built for Windows Terminal, Linux, and macOS. Core orchestration never imports Textual; telemetry flows over the versioned `EventBus` in `src/ui/events.py`.

## Launching

```bash
# Default: full-screen Mission Control TUI (exports clean transcript on exit)
python main.py

# Route internal debug logs cleanly to the F12 Debug pane
python main.py --debug

# Classic Rich print loop
python main.py --classic

# Animation & color fallbacks
python main.py --no-anim          # AnimationGovernor forced to OFF
python main.py --ascii            # Pure ASCII glyphs
python -m src.ui.dev.simulator    # Offline demo simulator (no API keys/Redis/Chroma)
python -m src.ui.dev.filmstrip boot  # Export SVG frames + docs/tui/filmstrip_boot.html
```

---

## Layout & Responsive Breakpoints

```
┌──────────────────────────────────────────────────────────────────────────┐
│ APEX (23x4 gradient) ▸ OMEGA  ◆ workspace  ▐Gemini ● 412ms▌ ▐Groq ●▌ $0 │
├──────────────┬────────────────────────────────────────┬──────────────────┤
│ MASCOT       │  ▎ you   hi                            │ TASK DAG         │
│ FULL (16x8)  │                                        │ ◆ plan        ✓  │
│ / MINI (8x4) │  ╭─ APEX · Gemini 3.1 Pro · 1.2s ───╮  │ ├─● research ▓▓░ │
│              │  │ Good evening. What's the play?   │  │ └─○ build        │
│ LAYERS 24/24 │  │ Sunday, 06 December 2026         │  │                  │
│ T1 ● · · ·   │  ╰──────────────────────────────────╯  │ TELEMETRY        │
│ T2 · ● · ·   │                                        │ CPU ▁▂▃▅▇   75%  │
│ T3 · · ● ·   │  ◇ code_compass.analyze  ✓      0.4s   │ RAM ▅▅▆▇▇   86%  │
│ T4 · · · ●   │                                        │ SWARM + MEM      │
├──────────────┴────────────────────────────────────────┴──────────────────┤
│ ╭─ ▐DEFAULT▌ ❯ /ana▌                                                   ╮ │
│ ╰──────────────────────────────────────────────────────────────────────╯ │
│ ⏎ send · / cmds · ⇧Tab DEFAULT · ^P palette · F3 anim:HIGH  ░▒▓ ▸ walker │
└──────────────────────────────────────────────────────────────────────────┘
```

| Width (cols) | Layout Mode | Behavior |
| --- | --- | --- |
| `>= 140` | `full` | 3-column Mission Control HUD + `FULL` mascot (`16x8`) + `23x4` TopBar wordmark |
| `100 - 139` | `compact` | Left rail (`MINI` `8x4` mascot + `LayerGrid`) + Tabbed Center / Right Rail (`Alt+1`/`Alt+3`) |
| `< 100` | `narrow` | Single-pane tabbed switcher (`Alt+1` Stream / `Alt+2` Agent / `Alt+3` Ops) |
| `< 60` | `paused` | Animations automatically pause |

---

## 24-Layer Derivation Note (`src/ui/layers.py`)

`architecture.md` describes APEX's subsystems narratively across sections without numbering 24 layers, while `README.md` (`The 24-Layer Sovereign Stack`) lists **25 rows** (`L1..L24` omitting `L5`, plus `L5B` and `L10B`). Rather than inventing an unbacked layer, `APEX_LAYERS` in `src/ui/layers.py` maps 24 real code modules cleanly into a `6x4` grid across Tiers 1–4. Every lit cell decays exponentially (`tau = 1.5s`) strictly from real EventBus events carrying `layer_id` (plus one 2s idle heartbeat).

---

## Animation Quality Governor (`src/ui/governor.py`)

| Tier | Mascot Rate | Visual Features | Trigger |
| --- | --- | --- | --- |
| `ULTRA` | `30 fps` | Dust particles, border phase drift, scanline boot | Auto-promotes from `HIGH` after `20s` with `p95 < 18ms` and CPU `< 60%` |
| `HIGH` | `20 fps` | Default; event-triggered pulses & 35%/12% wordmark halo | Starting tier; or `F3` cycle |
| `LOW` | `10 fps` | Spinners & state transitions only | Auto-demotes when `p95 > 33ms` (1s) or CPU `> 85%` / RAM `> 90%` (3s) |
| `OFF` | `0 fps` | Static frames (`--no-anim`) | `F3` manual cycle or `--no-anim` |

---

## Keybindings

| Key | Action |
| --- | --- |
| `Tab` / `Shift+Tab` (global) | Cycle focus across HUD panels (eyes track focus); `Shift+Tab` inside Composer cycles `DEFAULT`/`GENIUS`/`AUTONOMOUS` |
| `z` or `F11` | Maximize / restore focused panel |
| `c` | Collapse / expand focused panel |
| `Ctrl+P` | Fuzzy Command Palette |
| `Ctrl+L` | Clear conversation stream |
| `F1` | Keybinding Help overlay |
| `F2` | Cycle WCAG-verified themes (`armory`, `high-contrast`, `colorblind-safe`, `obsidian`) |
| `F3` | Cycle Animation Governor tier (`HIGH` -> `ULTRA` -> `LOW` -> `OFF`) |
| `F12` | Toggle `--debug` diagnostic drawer |
| `Ctrl+C` (twice in 2s) | Exit HUD and print full clean transcript to normal terminal buffer |

---

## Before / After Defect Guard Matrix (v1 -> v2)

| # | Rejected v1 Defect | v2 Architectural Fix | Guarding Test |
| --- | --- | --- | --- |
| 1 | Scrolling Rich print log instead of alt-screen full UI | Full-screen `ApexHudApp` is now default in `main.py` (`--classic` preserves legacy loop; normal-buffer transcript printed on exit) | `tests/test_tui_adapters.py::test_parse_cli_flags` & `tests/test_tui_snapshots.py` |
| 2 | Mixed illegible header wordmark | Canonical `5x7` pixel bitmap (`A P E X`) rendered at `x1` (`23x4`) in TopBar & `x2` (`46x7`) on Splash with cyan->magenta gradient and bg-only halo | `tests/test_tui_snapshots.py::test_snapshot_idle` & `src/ui/pixel/engine.py` |
| 3 | Fake `"Good morning"` at night & `"All systems at 100%"` above `RAM 86%` | `ReasoningStream` & `main.py` derive greeting via `TimeContext.greeting()` and boot summary from real `BootStepEvent` health checks (`N/24 online \| K degraded`) | `tests/test_tui_v2_gates.py::test_truthfulness_no_debug_leak_and_boot_degradation_and_greeting` & `test_layer_grid_reflects_real_health` |
| 4 | `"[DEBUG] Raw input"` leaked into conversation/stdout | Gated strictly behind `--debug` and routed to `DebugPane` (`F12`) via `DebugLogEvent` | `tests/test_tui_v2_gates.py::test_truthfulness_no_debug_leak_and_boot_degradation_and_greeting` |
| 5 | Repeated stale status lines in scrollback | Live telemetry moved cleanly into docked `HeaderBar`, `TelemetryPanel`, and single bottom live footer (`WALKER` + `F3` governor tier) | `tests/test_tui_snapshots.py::test_snapshot_idle` & `test_snapshot_streaming` |
| 6 | Uncontrolled hues, pure `#000`, low-contrast dim blue, emoji glyphs | Mission Control palette (`#0a0e14`/`#0f1620`/`#141d2a`), 3-hue restraint, half-block pill caps (`▐▌`), strict `src/ui/glyphs.py` (`cell_len==1`, zero emoji) | `tests/test_tui_v2_gates.py::test_wcag_contrast_all_themes_strict` & `test_glyph_registry_strict_cell_width_1` |
| 7 | Missing right panel borders & overflowing content widths | `overflow-x: hidden`, strict container widths, and compact right-rail tab switching (`100-139`) | `tests/test_tui_v2_gates.py::test_width_ruler_80_100_120_150_200_no_overflow_and_right_border` |
