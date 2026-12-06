# APEX Armory HUD v2.1 ("Mission Control — Unslopped")

The APEX Armory HUD is a full-screen, alternate-screen Textual + Rich cockpit interface built over a typed asyncio `EventBus` (`src/ui/events.py`). Core orchestration never imports Textual.

## Two States, One Layout (`HERO` <-> `WORK`)

Both states share a single `#hud-body` container tree so composer input and scroll history survive the `400ms` `in_out_cubic` HERO -> WORK transition:

- **HERO** (`has_messages == False`): Left/center/right rails hidden. Centered `HeroStage` scaling cleanly by terminal height (`>=42` rows: `32×16` mascot ×2 + `46×7` wordmark ×2 lit-pixels only; `30–41` rows: `16×8` mascot ×1 + `46×7` wordmark ×2; `<30` rows: `23×4` wordmark ×1 only), letter-spaced tagline, ONE factual health line, and surface-tint command chips. Wordmark bright-band sweep runs every `12s`.
- **WORK** (`on first submit`): TopBar (`1` row raised `#141d2a`, no frame, letter-spaced gradient `A P E X`, health-only provider dots) | Left rail (`#0f1620`, borderless `16×8` mascot + ground shadow + 1 factual `verb · elapsed` line + `4×6` 2-col-cell `LayerGrid`) | Center (`#0a0e14`, borderless scrolling conversation, `1`-col scrollbar) | Right rail (`#0f1620`, non-scrolling, priority height-budgeted: always-on `TELEMETRY` + silence-by-default `TASK DAG`, `SWARM`, `COMPASS`, `MCP`, `CACHE`, `EVOLVE`, `VOICE`).
- **WALKER TRACK**: `2` rows directly above the composer rendering an `8×4` px (`8×2` cells) half-block sprite standing on the composer's top edge (hidden in HERO, slash popup open, or width `<100`). Zero text labels.

---

## Launching

```bash
python main.py                  # Full-screen v2.1 HUD (prints normal-buffer transcript on exit)
python main.py --debug          # Route internal [DEBUG] logs strictly to F12 Debug pane
python main.py --classic        # Legacy Rich CLI loop
python main.py --no-anim        # Force AnimationGovernor tier OFF
python main.py --ascii          # Pure ASCII glyphs
python -m src.ui.dev.filmstrip all  # Export SVG scenes, filmstrip_boot.html, filmstrip_transition.html
```

---

## Defect Guard Matrix (11 Defects Mapped to Tests)

| # | Defect Guarded | v2.1 Architectural Fix | Automated Test |
| --- | --- | --- | --- |
| 1 | Scrolling Rich print log instead of alt-screen UI | Full-screen `ApexHudApp` default; `--classic` preserves legacy loop; exit transcript to normal buffer | `tests/test_tui_adapters.py::test_parse_cli_flags` |
| 2 | Mixed illegible header wordmark | Canonical `5×7` bitmap at `×2` (`46×7` lit-pixels-only in HERO/boot) + 1-row gradient `A P E X` in TopBar | `tests/test_tui_snapshots.py::test_snapshot_hero` & `test_snapshot_idle` |
| 3 | Fake `"Good morning"` / `"All systems at 100%"` | Greeting removed in HUD; boot emits single factual `N/24 layers online · K ms` from real `BootStepEvent` checks | `tests/test_tui_v2_gates.py::test_boot_truthfulness_failed_redis_and_debug_routing` |
| 4 | `"[DEBUG] Raw input"` leaked into UI | Suppressed unless `--debug`; routed strictly to `F12` `DebugPane` | `tests/test_tui_v2_gates.py::test_slop_linter_hero_and_work` & `test_boot_truthfulness_...` |
| 5 | Stale status lines repeated in scrollback | Status lives in 1-row `HeaderBar`, `TelemetryPanel`, and 1-row footer | `tests/test_tui_snapshots.py::test_snapshot_streaming` |
| 6 | Uncontrolled hues, `#000` bg, emoji | Surface hierarchy (`#0a0e14`/`#0f1620`/`#141d2a`), cyan chrome, green/amber/red health only, `<=3` idle WORK hue buckets, no emoji/Wide glyphs | `tests/test_tui_v2_gates.py::test_idle_frame_max_3_hue_buckets`, `test_wcag_contrast_all_themes_strict`, `test_glyph_registry_strict_cell_width_1` |
| 7 | Missing right panel borders / width overflow | `overflow-x: hidden`, strict container widths, right rail becomes tabs at `100-139` cols | `tests/test_tui_v2_gates.py::test_width_ruler_80_100_120_150_200` |
| 8 | `"idle / standby / none / walker / MASCOT"` slop placeholders | Silence by default: optional panels hide cleanly until content exists; zero `"walker"` or `"MASCOT"` text labels | `tests/test_tui_v2_gates.py::test_slop_linter_hero_and_work` & `tests/test_tui_widgets_p4.py` |
| 9 | Unnecessary box borders & outer screen frame | Borders ONLY on focused element and focused composer; regions separated by surface tint + 1-cell gutters | `src/ui/theme.py::build_hud_css` & `tests/test_tui_snapshots.py` |
| 10 | Right-rail overflow / misaligned telemetry values | Priority collapse (`_budget_right_rail`) prevents right-rail scrolling; `LABEL(4) \| meter(10) \| value(8)` enforces identical right edge | `tests/test_tui_v2_gates.py::test_no_overflow_or_right_rail_scroll_worst_case` & `test_telemetry_alignment_identical_right_edge` |
| 11 | Jarring landing -> workspace switch / truncated hero | Unified container tree scales HERO by rows (`>=42`, `30-41`, `<30`) and morphs `400ms` into WORK keeping composer text intact | `tests/test_tui_v2_gates.py::test_hero_row_scaling_and_transition_preserves_input` & `test_snapshot_hero_to_work_transition` |
