"""
`pytest-textual-snapshot` visual regression suite for APEX Armory HUD v2.
Covers boot choreography (t=0.5, 1.0, 1.5, 2.5s), idle, streaming, tool_running,
error+healing, approval_modal, slash_popup, and compact breakpoint at 150x45 & 100x30.
"""

from __future__ import annotations

import asyncio
import datetime
import sys
from pathlib import Path
from unittest.mock import patch

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.ui.app import ApexHudApp
from src.ui.dev.filmstrip import _FixedDateTime, SandboxOutputEvent_safe
from src.ui.events import (
    AgentStateChanged,
    BootStepEvent,
    CompassProgress,
    ErrorEvent,
    EventBus,
    McpServerStatus,
    MemoryEvent,
    RecoveredEvent,
    RouterSwitchEvent,
    SwarmAgentUpdate,
    TaskGraphUpdated,
    TelemetryTick,
    TokenStream,
)
from src.ui.widgets.boot_sequence import BootSequence


@pytest.fixture(autouse=True)
def _freeze_wall_clock():
    with patch("datetime.datetime", _FixedDateTime), patch("src.core.time_context.datetime", _FixedDateTime):
        yield


def _make_app() -> tuple[EventBus, ApexHudApp]:
    bus = EventBus()
    app = ApexHudApp(
        bus=bus,
        simulator=False,
        no_anim=True,
        debug_mode=False,
        skip_boot=True,
        workspace="ai-portfolio-showcase",
    )
    return bus, app


async def _seed_common(bus: EventBus) -> None:
    await bus.publish(BootStepEvent(layer="Redis", status="degraded", layer_id="L2"))
    await bus.publish(BootStepEvent(layer="Chroma", status="online", layer_id="L12"))
    await bus.publish(
        RouterSwitchEvent(provider="gemini", model="Gemini 3.1 Pro", active=True, health="online", latency_ms=412.0, layer_id="L3")
    )
    await bus.publish(
        RouterSwitchEvent(provider="groq", model="Groq", active=False, health="online", latency_ms=92.0, layer_id="L1")
    )
    await bus.publish(
        TelemetryTick(cpu_percent=75.0, ram_percent=86.0, tokens_per_sec=142.0, session_usd=0.0042, budget_usd=5.0, model="Gemini 3.1 Pro", mode="DEFAULT", layer_id="L15")
    )
    await bus.publish(
        TaskGraphUpdated(
            action="replace",
            summary="HUD plan",
            nodes=[
                {"id": 1, "description": "plan", "status": "done", "deps": []},
                {"id": 2, "description": "research", "status": "running", "deps": [1]},
                {"id": 3, "description": "build", "status": "pending", "deps": [2]},
            ],
            edges=[(1, 2), (2, 3)],
            layer_id="L4",
        )
    )
    await bus.publish(SwarmAgentUpdate(agent_name="web", role="researcher", status="running", progress=0.75, layer_id="L10B"))
    await bus.publish(SwarmAgentUpdate(agent_name="code", role="coder", status="running", progress=0.35, layer_id="L10B"))
    await bus.publish(MemoryEvent(backend="cache", operation="hit", latency_ms=41.0, bypassed_llm=True, layer_id="L12"))
    await bus.publish(CompassProgress(status="ready", files_indexed=153, total_files=153, symbols_indexed=640, raw_tokens=18000, compressed_tokens=1400, layer_id="L13"))
    await bus.publish(McpServerStatus(server="context7", status="connected", latency_ms=22.0, tools_count=2, layer_id="L4"))


@pytest.mark.parametrize("t_val", [0.5, 1.0, 1.5, 2.5])
@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_boot_choreography(snap_compare, t_val: float, size: tuple[int, int]):
    bus, app = _make_app()

    async def _before(pilot):
        boot = BootSequence(
            bus,
            theme_name="armory",
            color_mode="truecolor",
            reduced_motion=False,
            force_full=True,
            fixed_time_sec=t_val,
            auto_dismiss=False,
        )
        app.push_screen(boot)
        await pilot.pause()
        if t_val >= 1.5:
            await bus.publish(BootStepEvent(layer="L1", status="online", layer_id="L1"))
            await bus.publish(BootStepEvent(layer="L2", status="degraded", layer_id="L2"))
            await bus.publish(BootStepEvent(layer="L3", status="online", layer_id="L3"))
            await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_idle(snap_compare, size: tuple[int, int]):
    bus, app = _make_app()

    async def _before(pilot):
        await _seed_common(bus)
        await bus.publish(AgentStateChanged(state="focus", message="standing by", layer_id="L19"))
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_streaming(snap_compare, size: tuple[int, int]):
    bus, app = _make_app()

    async def _before(pilot):
        await _seed_common(bus)
        await bus.publish(AgentStateChanged(state="coding", message="streaming", layer_id="L3"))
        await pilot.press("h", "i", "enter")
        await bus.publish(
            TokenStream(delta="Checking repo architecture.\n```python\nprint('ok')\n```", done=False, section="answer", model="Gemini 3.1 Pro")
        )
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_tool_running(snap_compare, size: tuple[int, int]):
    bus, app = _make_app()

    async def _before(pilot):
        await _seed_common(bus)
        await bus.publish(
            SandboxOutputEvent_safe(run_id="code_compass.analyze", stream="stdout", text="scanning...", elapsed_sec=0.4, timeout_sec=10.0, finished=False)
        )
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_error_healing(snap_compare, size: tuple[int, int]):
    bus, app = _make_app()

    async def _before(pilot):
        await _seed_common(bus)
        await bus.publish(ErrorEvent(severity="error", source_component="RedisManager", message="Socket reset", retry_attempt=1, max_retries=3, layer_id="L2"))
        await bus.publish(RecoveredEvent(source_component="RedisManager", recovery_ms=48.0, attempt=1, max_attempts=3, detail="Disk mirror", layer_id="L2"))
        await bus.publish(AgentStateChanged(state="healing", message="retry 1/3", layer_id="L2"))
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_approval_modal(snap_compare, size: tuple[int, int]):
    bus, app = _make_app()

    async def _before(pilot):
        await _seed_common(bus)
        asyncio.create_task(
            bus.request_approval(
                tool="shell",
                action="execute",
                command="python -m pytest tests/test_tui_v2_gates.py -q",
                sandboxed=True,
                timeout_sec=15,
                risk_level="medium",
            )
        )
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


@pytest.mark.parametrize("size", [(150, 45), (100, 30)])
def test_snapshot_slash_popup(snap_compare, size: tuple[int, int]):
    bus, app = _make_app()

    async def _before(pilot):
        await _seed_common(bus)
        await pilot.press("/", "a", "n", "a")
        await pilot.pause()

    assert snap_compare(app, terminal_size=size, run_before=_before)


def test_snapshot_compact_breakpoint(snap_compare):
    bus, app = _make_app()

    async def _before(pilot):
        await _seed_common(bus)
        await pilot.press("alt+3")
        await pilot.pause()

    assert snap_compare(app, terminal_size=(100, 30), run_before=_before)
