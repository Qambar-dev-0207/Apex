"""
APEX TUI v2 Redesign Gates:
- Width ruler test at 80 / 100 / 120 / 150 / 200 cols (no overflow, right borders present)
- Contrast linter (>=4.5 text, >=3.0 decorative) + glyph cell_len==1 & no-emoji
- Truthfulness tests (no [DEBUG] leak without --debug, time-aware greeting, honest boot summary)
- AnimationGovernor tiers & LayerGrid real-event decay
"""

from __future__ import annotations

import asyncio
import datetime
import sys
import time
from pathlib import Path
from unittest.mock import patch

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.core.time_context import TimeContext
from src.ui.app import ApexHudApp
from src.ui.events import (
    BootStepEvent,
    DebugLogEvent,
    EventBus,
    InputSubmitted,
    TelemetryTick,
    TokenStream,
)
from src.ui.glyphs import ALL_SINGLE_GLYPHS, verify_all_glyphs
from src.ui.governor import AnimationGovernor
from src.ui.layers import APEX_LAYERS, ARCHITECTURE_DERIVATION_NOTE
from src.ui.theme import THEMES, wcag_contrast_ratio
from src.ui.widgets.debug_pane import DebugPane
from src.ui.widgets.layer_grid import LayerGrid
from src.ui.widgets.reasoning_stream import ReasoningStream


def test_glyph_registry_strict_cell_width_1():
    verify_all_glyphs()
    assert len(ALL_SINGLE_GLYPHS) >= 35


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
async def test_width_ruler_80_100_120_150_200_no_overflow_and_right_border():
    for width, height in ((80, 30), (100, 30), (120, 40), (150, 45), (200, 50)):
        bus = EventBus()
        app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, no_anim=True)
        async with app.run_test(size=(width, height)) as pilot:
            await pilot.pause()
            await bus.publish(
                TelemetryTick(cpu_percent=75.0, ram_percent=86.0, session_usd=0.0042, tokens_per_sec=110.0)
            )
            await pilot.pause()

            # Render exact compositor strips via Textual screen compositor
            screen_lines = app.screen._compositor.render_update(full=True).strips
            assert len(screen_lines) == height
            for y, row_segs in enumerate(screen_lines):
                segs = list(row_segs) if not hasattr(row_segs, "cell_length") else [row_segs]
                total_cells = sum(s.cell_length for s in segs)
                row_text = "".join(s.text for s in segs)
                assert total_cells == width, f"w={width} row={y} cell_length={total_cells}"
                # Outer right border on Screen must be intact on right edge!
                assert row_text.endswith(("│", "┐", "┘")), f"w={width} row={y} missing right border: {row_text[-8:]!r}"

            # Also verify every displayed widget stays within terminal bounds
            for w in app.screen.query(".hud-panel"):
                if w.display:
                    assert w.region.right <= width, f"w={width} widget {w.id} overflows right={w.region.right}"


@pytest.mark.asyncio
async def test_truthfulness_no_debug_leak_and_boot_degradation_and_greeting():
    # 1. Verify TimeContext greetings across all 4 local-time buckets
    expected_hours = {8: "Good morning", 14: "Good afternoon", 19: "Good evening", 23: "Hello"}
    for hr, expected in expected_hours.items():
        class _MockDT(datetime.datetime):
            @classmethod
            def now(cls, tz=None):
                return cls(2026, 12, 6, hr, 36, 0, tzinfo=tz)

        with patch("src.core.time_context.datetime", _MockDT):
            assert TimeContext.greeting() == expected

    # 2. Verify no [DEBUG] in TUI unless --debug, and degraded Redis surfaces honestly
    bus = EventBus()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, debug_mode=False, no_anim=True)
    async with app.run_test(size=(150, 45)) as pilot:
        await pilot.pause()
        await pilot.press("h", "i", "enter")
        await bus.publish(BootStepEvent(layer="Redis", status="degraded", layer_id="L2", detail="disk fallback"))
        await bus.publish(BootStepEvent(layer="Chroma", status="online", layer_id="L12"))
        await bus.publish(TokenStream(delta="Checking repo.", done=True, section="answer", model="Gemini 3.1 Pro"))
        await pilot.pause()

        stream = app.query_one(ReasoningStream)
        summary = stream.format_boot_summary()
        assert "23/24 layers online" in summary
        assert "1 degraded: Redis" in summary
        assert "100%" not in summary

        # Confirm zero [DEBUG] in any rendered strip when debug_mode=False
        rendered_text = "\n".join(
            "".join(s.text for s in (list(row) if not hasattr(row, "text") else [row]))
            for row in app.screen._compositor.render_update(full=True).strips
        )
        assert "[DEBUG]" not in rendered_text
        assert "Raw input:" not in rendered_text

        # Confirm DebugPane stays hidden unless F12 / --debug, and DebugLogEvent goes ONLY there
        dbg = app.query_one(DebugPane)
        assert not dbg.has_class("open")
        await bus.publish(DebugLogEvent(level="DEBUG", message="Raw input: 'hi'", source="input"))
        await pilot.pause()
        assert len(dbg.entries) == 1
        assert "Raw input:" in dbg.entries[0]

        # Normal-buffer transcript export contains conversation, zero debug
        transcript = stream.export_transcript_text()
        assert "> hi" in transcript
        assert "Checking repo." in transcript
        assert "[DEBUG]" not in transcript


def test_animation_governor_promotion_and_demotion():
    gov = AnimationGovernor(initial_tier="HIGH")
    assert gov.tier == "HIGH"

    # Promotion: 20s sustained <18ms p95 and <60% CPU -> ULTRA
    gov.record_telemetry(35.0, 50.0, now=10.0)
    gov.record_frame(12.0, now=10.0)
    gov.record_frame(12.0, now=31.0)
    assert gov.tier == "ULTRA"

    # Demotion on sustained CPU > 85% for 3s
    gov.record_telemetry(92.0, 60.0, now=35.0)
    gov.record_telemetry(92.0, 60.0, now=38.5)
    assert gov.tier == "HIGH"

    # Demotion on sustained >33ms p95 frame time for 1s
    for i in range(30):
        gov.record_frame(45.0, now=40.0 + i * 0.05)
    assert gov.tier == "LOW"


@pytest.mark.asyncio
async def test_layer_grid_reflects_real_health():
    bus = EventBus()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, no_anim=True)
    async with app.run_test(size=(150, 45)) as pilot:
        await pilot.pause()
        grid = app.query_one(LayerGrid)
        await bus.publish(BootStepEvent(layer="Redis", status="degraded", layer_id="L2"))
        await pilot.pause()
        online, total, degraded, offline = grid.health_summary()
        assert total == 24
        assert online == 23
        assert "MEM" in degraded
        assert not offline
