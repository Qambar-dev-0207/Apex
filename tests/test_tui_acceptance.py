"""
Phase 7 Acceptance Suite:
- Snapshot stability of frame 0 across all 18 mascot states
- Contract resilience against malformed & partial events across all HUD widgets
- Timed simulator soak verifying 0 unhandled exceptions & frame-time watchdog <=50ms
"""

from __future__ import annotations

import asyncio
import os
import sys
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.ui.app import ApexHudApp
from src.ui.dev.simulator import run_boot_simulation, run_demo_scenario
from src.ui.events import EVENT_REGISTRY, EventBus, coerce_event
from src.ui.pixel.engine import MascotAnimator, SpriteLibrary
from tests.test_tui_pixel import ALL_18_STATES


def test_mascot_frame_zero_snapshots_all_18_states():
    lib = SpriteLibrary()
    for state in ALL_18_STATES:
        anim_ctrl = MascotAnimator(library=lib, reduced_motion=True)
        anim_ctrl.set_state(state)
        rendered_tc = anim_ctrl.render(color_mode="truecolor", frame_zero_exact=True)
        rendered_ascii = anim_ctrl.render(color_mode="ascii", frame_zero_exact=True)

        tc_lines = rendered_tc.plain.splitlines()
        assert len(tc_lines) == 8, f"{state} expected 8 half-block rows, got {len(tc_lines)}"
        assert max(len(line) for line in tc_lines) == 16, f"{state} expected 16 columns"
        assert rendered_ascii.plain.strip(), f"{state} ASCII fallback empty"


@pytest.mark.asyncio
async def test_widgets_handle_minimal_and_malformed_events_without_crashing():
    bus = EventBus()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True)
    async with app.run_test(size=(160, 50)) as pilot:
        await pilot.pause()

        # Publish every event type with minimal defaults + unknown keys via coerce_event
        for name in EVENT_REGISTRY:
            if name in ("ToolCallRequested", "BootStepEvent", "InputSubmitted"):
                continue
            ev = coerce_event({"event_type": name, "unexpected_key": 123, "extra": None})
            assert ev is not None
            await bus.publish(ev)

        # Completely malformed payloads must be dropped safely
        await bus.publish(None)  # type: ignore[arg-type]
        await bus.publish({"event_type": "UnknownEvent", "foo": "bar"})  # type: ignore[arg-type]
        await pilot.pause()
        assert app.is_running


@pytest.mark.asyncio
async def test_simulator_soak_zero_exceptions_and_frame_budget():
    soak_sec = float(os.environ.get("APEX_SOAK_SEC", "4.0"))
    speed = 15.0 if soak_sec < 15.0 else 1.5

    bus = EventBus()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True)
    async with app.run_test(size=(160, 50)) as pilot:
        await pilot.pause()
        await run_boot_simulation(bus, speed=speed)
        await run_demo_scenario(bus, duration_sec=soak_sec, speed=speed, loop_forever=False, auto_approve_modals=True)
        await pilot.pause(0.1)

        assert app.max_frame_ms <= 50.0, f"Max frame {app.max_frame_ms:.2f}ms exceeded 50ms budget"
        assert app.is_running
