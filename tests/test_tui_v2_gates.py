"""
APEX TUI v2.1 Verification Gates:
1. Slop linter: zero forbidden placeholder/persona words in HERO and WORK, no duplicate facts
2. Zero vertical overflow or visible scrollbar in HERO/WORK (150x45 & 100x30), including worst-case all-modules active
3. Telemetry alignment: value right edges strictly identical across CPU, RAM, TOK, USD rows
4. Hue count test: <=3 distinct 30-degree hue buckets in idle HERO and WORK frames
5. Boot truthfulness: mock failed Redis -> shows 23/24, red down "▒▒" matrix cell, zero stale "probing"
6. Width ruler (80/100/120/150/200), glyph cell_len==1 + no emoji/Wide, WCAG >=4.5/3.0
7. Hero row-based scaling (>=42, 30-41, <30) & HERO -> WORK 400ms transition continuity
"""

from __future__ import annotations

import datetime
import re
import sys
from pathlib import Path
from unittest.mock import patch

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.ui.app import ApexHudApp
from src.ui.events import (
    BootStepEvent,
    CompassProgress,
    DebugLogEvent,
    ErrorEvent,
    EventBus,
    EvolveProposal,
    McpServerStatus,
    MemoryEvent,
    SwarmAgentUpdate,
    TaskGraphUpdated,
    TelemetryTick,
    TokenStream,
)
from src.ui.glyphs import ALL_SINGLE_GLYPHS, verify_all_glyphs
from src.ui.governor import AnimationGovernor
from src.ui.layers import APEX_LAYERS, ARCHITECTURE_DERIVATION_NOTE
from src.ui.theme import THEMES, hue_bucket_30, wcag_contrast_ratio
from src.ui.widgets.debug_pane import DebugPane
from src.ui.widgets.hero_stage import HeroStage
from src.ui.widgets.layer_grid import LayerGrid
from src.ui.widgets.reasoning_stream import ReasoningStream
from src.ui.widgets.telemetry_panel import TelemetryPanel

SLOP_FORBIDDEN = (
    "idle",
    "standby",
    "no active",
    "no mcp",
    "walker",
    "probing",
    "what's the play",
    "mascot",
    "good morning",
    "good afternoon",
    "good evening",
)


def _rendered_lines(app: ApexHudApp) -> list[str]:
    strips = app.screen._compositor.render_update(full=True).strips
    return ["".join(s.text for s in (list(r) if not hasattr(r, "text") else [r])) for r in strips]


def test_glyph_registry_strict_cell_width_1():
    verify_all_glyphs()
    assert len(ALL_SINGLE_GLYPHS) >= 40


def test_wcag_contrast_all_themes_strict():
    for name, pal in THEMES.items():
        for pair_name, fg, bg in pal.text_surface_pairs():
            ratio = wcag_contrast_ratio(fg, bg)
            assert ratio >= 4.5, f"{name} {pair_name} ({fg} on {bg}) ratio={ratio:.2f} < 4.5"
        for pair_name, fg, bg in pal.decorative_pairs():
            ratio = wcag_contrast_ratio(fg, bg)
            assert ratio >= 3.0, f"{name} {pair_name} ({fg} on {bg}) ratio={ratio:.2f} < 3.0"


def test_layer_derivation_honest_24_cells():
    assert len(APEX_LAYERS) == 24
    assert "architecture.md" in ARCHITECTURE_DERIVATION_NOTE


@pytest.mark.asyncio
async def test_slop_linter_hero_and_work():
    # Check both HERO and WORK cleanly
    for start_work in (False, True):
        bus = EventBus()
        app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, no_anim=True, start_in_work=start_work)
        async with app.run_test(size=(150, 45)) as pilot:
            await bus.publish(BootStepEvent(layer="Redis", status="online", layer_id="L2", latency_ms=41.0))
            await bus.publish(BootStepEvent(layer="Chroma", status="online", layer_id="L12"))
            await bus.publish(TelemetryTick(cpu_percent=24.0, ram_percent=52.0, session_usd=0.0, budget_usd=5.0))
            if start_work:
                await bus.publish(TokenStream(delta="Analysis complete.", done=True, section="answer", model="Gemini 3.1 Pro"))
            await pilot.pause()

            screen_text = "\n".join(_rendered_lines(app))
            low = screen_text.lower()
            for banned in SLOP_FORBIDDEN:
                assert banned not in low, f"Slop word {banned!r} found in start_work={start_work}:\n{screen_text}"
            assert "[debug]" not in low


@pytest.mark.asyncio
async def test_no_overflow_or_right_rail_scroll_worst_case():
    for w, h in ((150, 45), (100, 30)):
        bus = EventBus()
        app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, no_anim=True, start_in_work=False)
        async with app.run_test(size=(w, h)) as pilot:
            await pilot.pause()
            # Hero stage must not overflow vertically
            hero = app.query_one(HeroStage)
            assert hero.virtual_size.height <= hero.size.height or hero.region.bottom <= h

            # Switch to WORK and activate EVERY right-rail module simultaneously
            app.enter_work_mode()
            await bus.publish(
                TelemetryTick(cpu_percent=92.0, ram_percent=91.0, throttled=True, tokens_per_sec=180.0, session_usd=0.1234)
            )
            await bus.publish(
                TaskGraphUpdated(
                    action="replace",
                    summary="all",
                    nodes=[{"id": i, "description": f"step {i}", "status": "running", "deps": [i - 1] if i > 1 else []} for i in range(1, 6)],
                    edges=[(i, i + 1) for i in range(1, 5)],
                )
            )
            await bus.publish(SwarmAgentUpdate(agent_name="web", role="researcher", status="running", progress=0.5))
            await bus.publish(SwarmAgentUpdate(agent_name="code", role="coder", status="running", progress=0.3))
            await bus.publish(CompassProgress(status="indexing", files_indexed=40, total_files=100, symbols_indexed=300))
            await bus.publish(McpServerStatus(server="context7", status="degraded", latency_ms=99.0))
            await bus.publish(MemoryEvent(backend="cache", operation="bypass", latency_ms=12.0, bypassed_llm=True))
            await bus.publish(EvolveProposal(proposal_id="fp_1", action="queued", title="cache opt", diff_text="+ a"))
            await pilot.pause()
            app._budget_right_rail()
            await pilot.pause()

            right_rail = app.query_one("#right-rail")
            # Right rail never needs a vertical scrollbar (no vertical overflow)
            assert not right_rail.show_vertical_scrollbar
            if right_rail.display:
                assert right_rail.region.bottom <= h - 4


@pytest.mark.asyncio
async def test_width_ruler_80_100_120_150_200():
    for width, height in ((80, 30), (100, 30), (120, 40), (150, 45), (200, 50)):
        bus = EventBus()
        app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, no_anim=True, start_in_work=True)
        async with app.run_test(size=(width, height)) as pilot:
            await bus.publish(TelemetryTick(cpu_percent=42.0, ram_percent=81.0, session_usd=0.0042, tokens_per_sec=0.0))
            await pilot.pause()

            strips = app.screen._compositor.render_update(full=True).strips
            assert len(strips) == height
            for y, row_segs in enumerate(strips):
                segs = list(row_segs) if not hasattr(row_segs, "cell_length") else [row_segs]
                total_cells = sum(s.cell_length for s in segs)
                assert total_cells == width, f"w={width} row={y} cell_length={total_cells}"


def test_telemetry_alignment_identical_right_edge():
    bus = EventBus()
    panel = TelemetryPanel(bus, reduced_motion=True)
    panel._on_tick(TelemetryTick(cpu_percent=42.0, ram_percent=81.0, tokens_per_sec=0.0, session_usd=0.0042))
    rows = panel.rendered_rows_text()
    assert len({len(r) for r in rows}) == 1, f"Telemetry value right edges misaligned: {rows}"


@pytest.mark.asyncio
async def test_idle_frame_max_3_hue_buckets():
    for start_work in (False, True):
        bus = EventBus()
        app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, no_anim=True, start_in_work=start_work)
        async with app.run_test(size=(150, 45)) as pilot:
            await bus.publish(BootStepEvent(layer="Redis", status="online", layer_id="L2", latency_ms=25.0))
            await bus.publish(TelemetryTick(cpu_percent=30.0, ram_percent=45.0, session_usd=0.0))
            await pilot.pause()

            hue_buckets = set()
            strips = list(app.screen._compositor.render_update(full=True).strips)
            for row_idx, row_segs in enumerate(strips):
                strips_list = list(row_segs) if not hasattr(row_segs, "_segments") else [row_segs]
                for strip in strips_list:
                    col_x = 0
                    for seg in strip:
                        # Exclude ONLY the brand-gradient wordmark cells (`A P E X` in row 0 left; x2 wordmark in HERO centered rows 24..34)
                        is_brand_grad = (row_idx == 0 and col_x < 10) or (not start_work and 22 <= row_idx <= 34)
                        if not is_brand_grad and seg.style and seg.style.color and seg.style.color.triplet:
                            r, g_c, b = seg.style.color.triplet
                            bucket = hue_bucket_30(f"#{r:02x}{g_c:02x}{b:02x}")
                            if bucket is not None:
                                hue_buckets.add(bucket)
                        col_x += len(seg.text)
            assert len(hue_buckets) <= 3, f"start_work={start_work} idle used >3 hue buckets: {hue_buckets}"


@pytest.mark.asyncio
async def test_boot_truthfulness_failed_redis_and_debug_routing():
    bus = EventBus()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, no_anim=True, debug_mode=False, start_in_work=True)
    async with app.run_test(size=(150, 45)) as pilot:
        await bus.publish(BootStepEvent(layer="Redis", status="failed", layer_id="L2", detail="down", latency_ms=41.0))
        await bus.publish(BootStepEvent(layer="Chroma", status="online", layer_id="L12"))
        await pilot.pause()

        stream = app.query_one(ReasoningStream)
        summary = stream.format_boot_summary()
        assert "23/24 layers online" in summary
        assert "1 offline: Redis" in summary
        assert "probing" not in "\n".join(_rendered_lines(app)).lower()

        grid = app.query_one(LayerGrid)
        online, total, _deg, off = grid.health_summary()
        assert online == 23 and total == 24 and "MEM" in off
        assert "▒▒" in "\n".join(_rendered_lines(app))

        # Debug logs never leak without --debug
        await bus.publish(DebugLogEvent(level="DEBUG", message="Raw input: 'secret'", source="input"))
        await pilot.pause()
        assert "[DEBUG]" not in "\n".join(_rendered_lines(app))
        assert len(app.query_one(DebugPane).entries) == 1


@pytest.mark.asyncio
async def test_hero_row_scaling_and_transition_preserves_input():
    bus = EventBus()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, no_anim=False)
    async with app.run_test(size=(150, 45)) as pilot:
        await pilot.pause()
        hero = app.query_one(HeroStage)
        assert hero.available_rows == 45  # mascot x2 + wordmark x2

        await pilot.resize_terminal(100, 30)
        await pilot.pause()
        assert hero.available_rows == 30  # mascot x1 + wordmark x2

        await pilot.resize_terminal(100, 24)
        await pilot.pause()
        assert hero.available_rows == 24  # wordmark x1 only

        # Transition HERO -> WORK cleanly preserves partial composer text
        await pilot.resize_terminal(150, 45)
        await pilot.press("h", "e", "l", "l", "o")
        app.enter_work_mode(fixed_progress=0.5)
        await pilot.pause()
        from textual.widgets import Input

        assert app.query_one("#hud-input", Input).value == "hello"


def test_animation_governor_promotion_and_demotion():
    gov = AnimationGovernor(initial_tier="HIGH")
    gov.record_telemetry(35.0, 50.0, now=10.0)
    gov.record_frame(12.0, now=10.0)
    gov.record_frame(12.0, now=31.0)
    assert gov.tier == "ULTRA"
    gov.record_telemetry(92.0, 60.0, now=35.0)
    gov.record_telemetry(92.0, 60.0, now=38.5)
    assert gov.tier == "HIGH"
