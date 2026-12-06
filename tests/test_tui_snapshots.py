"""
`pytest-textual-snapshot` visual regression suite for APEX Armory HUD v2.1.
Covers HERO, HERO->WORK transition (t=0..0.5s every 50ms), WORK idle, WORK streaming,
tool_running, error+healing, approval_modal, slash_popup, and compact breakpoint.
"""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path
from unittest.mock import patch

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.ui.app import ApexHudApp
from src.ui.dev.filmstrip import _FixedDateTime, _seed_common
from src.ui.events import (
    AgentStateChanged,
    BootStepEvent,
    ErrorEvent,
    EventBus,
    RecoveredEvent,
    SandboxOutputEvent,
    TaskGraphUpdated,
    TokenStream,
)
from src.ui.widgets.boot_sequence import BootSequence


@pytest.fixture(autouse=True)
def _freeze_wall_clock():
    with patch("datetime.datetime", _FixedDateTime), patch("src.core.time_context.datetime", _FixedDateTime):
        yield


def _make_app(*, start_in_work: bool = True) -> tuple[EventBus, ApexHudApp]:
    bus = EventBus()
    app = ApexHudApp(
        bus=bus,
        simulator=False,
        no_anim=True,
        debug_mode=False,
        skip_boot=True,
        workspace="ai-portfolio-showcase",
        start_in_work=start_in_work,
    )
    return bus, app


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_hero(snap_compare, size: tuple[int, int]):
    bus, app = _make_app(start_in_work=False)

    async def _before(pilot):
        await _seed_common(bus, in_work=False)
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("ms", [0, 100, 200, 300, 400, 500])
def test_snapshot_hero_to_work_transition(snap_compare, ms: int):
    bus, app = _make_app(start_in_work=False)

    async def _before(pilot):
        await _seed_common(bus, in_work=False)
        await bus.publish(TaskGraphUpdated(action="replace", summary="analyze", nodes=[{"id": 1, "description": "plan", "status": "running", "deps": []}], edges=[]))
        app.in_hero = True
        app.enter_work_mode(fixed_progress=min(1.0, max(0.0, (ms / 1000.0) / 0.40)))
        await pilot.pause()

    assert snap_compare(app, terminal_size=(150, 45), run_before=_before)


@pytest.mark.parametrize("t_val", [0.5, 1.0, 1.5, 2.5])
def test_snapshot_boot_choreography(snap_compare, t_val: float):
    bus, app = _make_app(start_in_work=False)

    async def _before(pilot):
        boot = BootSequence(
            bus, theme_name="armory", color_mode="truecolor", reduced_motion=False, force_full=True, fixed_time_sec=t_val, auto_dismiss=False
        )
        app.push_screen(boot)
        await pilot.pause()
        if t_val >= 1.5:
            await bus.publish(BootStepEvent(layer="L1", status="online", layer_id="L1"))
            await bus.publish(BootStepEvent(layer="L2", status="degraded", layer_id="L2"))
            await bus.publish(BootStepEvent(layer="L3", status="online", layer_id="L3"))
            await pilot.pause()

    assert snap_compare(app, terminal_size=(150, 45), run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_idle(snap_compare, size: tuple[int, int]):
    bus, app = _make_app(start_in_work=True)

    async def _before(pilot):
        await _seed_common(bus, in_work=True)
        await bus.publish(AgentStateChanged(state="focus", message="153 files", layer_id="L19"))
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_streaming(snap_compare, size: tuple[int, int]):
    bus, app = _make_app(start_in_work=True)

    async def _before(pilot):
        await _seed_common(bus, in_work=True)
        await bus.publish(AgentStateChanged(state="coding", message="streaming", layer_id="L3"))
        await pilot.press("h", "i", "enter")
        await bus.publish(
            TokenStream(delta="Inspecting repository layers.\n```python\nprint('ok')\n```", done=False, section="answer", model="Gemini 3.1 Pro")
        )
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_tool_running(snap_compare, size: tuple[int, int]):
    bus, app = _make_app(start_in_work=True)

    async def _before(pilot):
        await _seed_common(bus, in_work=True)
        await bus.publish(
            SandboxOutputEvent(run_id="code_compass.analyze", stream="stdout", text="scanning...", elapsed_sec=0.4, timeout_sec=10.0, finished=False)
        )
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_error_healing(snap_compare, size: tuple[int, int]):
    bus, app = _make_app(start_in_work=True)

    async def _before(pilot):
        await _seed_common(bus, in_work=True)
        await bus.publish(ErrorEvent(severity="error", source_component="RedisManager", message="Socket reset", retry_attempt=1, max_retries=3, layer_id="L2"))
        await bus.publish(RecoveredEvent(source_component="RedisManager", recovery_ms=48.0, attempt=1, max_attempts=3, detail="Disk mirror", layer_id="L2"))
        await bus.publish(AgentStateChanged(state="healing", message="1/3", layer_id="L2"))
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_approval_modal(snap_compare, size: tuple[int, int]):
    bus, app = _make_app(start_in_work=True)

    async def _before(pilot):
        await _seed_common(bus, in_work=True)
        asyncio.create_task(
            bus.request_approval(
                tool="shell", action="execute", command="python -m pytest tests/test_tui_v2_gates.py -q", sandboxed=True, timeout_sec=15, risk_level="medium"
            )
        )
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_slash_popup(snap_compare, size: tuple[int, int]):
    bus, app = _make_app(start_in_work=True)

    async def _before(pilot):
        await _seed_common(bus, in_work=True)
        await pilot.press("/", "a", "n", "a")
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


def test_snapshot_compact_breakpoint(snap_compare):
    bus, app = _make_app(start_in_work=True)

    async def _before(pilot):
        await _seed_common(bus, in_work=True)
        await pilot.press("alt+3")
        await pilot.pause()

    assert snap_compare(app, terminal_size=(100, 30), run_before=_before)
