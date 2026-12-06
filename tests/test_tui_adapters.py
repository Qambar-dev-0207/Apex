"""Phase 6 verification: BootSequence, non-blocking TelemetryPoller, EngineEventBridge, CLI flags."""

from __future__ import annotations

import ast
import asyncio
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import main as apex_main
from src.ui.adapters.engine_adapter import EngineEventBridge
from src.ui.adapters.telemetry_poller import TelemetryPoller
from src.ui.app import ApexHudApp
from src.ui.events import BootStepEvent, EventBus, TelemetryTick, TokenStream
from src.ui.widgets.boot_sequence import BootSequence


class _FakeParallelExecutor:
    async def run(self, plan):
        return {"ok": True}


class _FakeEngine:
    def __init__(self):
        self.console = None
        self.parallel_executor = _FakeParallelExecutor()
        self.economy_mode = False
        self.auto_think_enabled = False

    async def load_system(self, progress=None):
        if progress:
            await progress("Memory online")
            await progress("Router online")

    async def handle_user_turn(self, text: str) -> bool:
        if self.console:
            self.console.print(f"Processed: {text}")
        return True


def test_parse_cli_flags():
    default = apex_main.parse_cli_flags([])
    assert default.tui is True
    assert default.no_anim is False
    assert default.ascii is False
    assert default.debug is False

    classic = apex_main.parse_cli_flags(["--classic", "--debug"])
    assert classic.tui is False
    assert classic.debug is True

    tui = apex_main.parse_cli_flags(["--tui", "--no-anim", "--ascii"])
    assert tui.tui is True
    assert tui.no_anim is True
    assert tui.ascii is True


@pytest.mark.asyncio
async def test_telemetry_poller_emits_live_tick():
    bus = EventBus()
    ticks = []
    bus.subscribe(TelemetryTick, lambda ev: ticks.append(ev))
    poller = TelemetryPoller(bus, interval_sec=0.5)
    poller.start()
    await asyncio.sleep(0.15)
    await poller.stop()
    assert len(ticks) >= 1
    assert ticks[0].simulated is False
    assert ticks[0].ram_percent >= 0.0


@pytest.mark.asyncio
async def test_engine_bridge_boots_and_captures_output():
    bus = EventBus()
    engine = _FakeEngine()
    bridge = EngineEventBridge(engine, bus)
    streams = []
    boots = []
    bus.subscribe(TokenStream, lambda ev: streams.append(ev))
    bus.subscribe(BootStepEvent, lambda ev: boots.append(ev))

    await bridge.boot_engine()
    assert any(b.status == "online" for b in boots)

    await bridge.handle_prompt("ping")
    await bridge.shutdown()
    assert any("Processed: ping" in s.delta for s in streams)


@pytest.mark.asyncio
async def test_boot_sequence_modal_skips_on_escape():
    bus = EventBus()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=False, no_anim=False, force_full_boot=True)
    async with app.run_test(size=(150, 44)) as pilot:
        await pilot.pause()
        assert isinstance(app.screen, BootSequence)
        await bus.publish(BootStepEvent(layer="Boot kernel", status="online", latency_ms=12.0))
        await pilot.pause()
        await pilot.press("escape")
        await pilot.pause()
        assert not isinstance(app.screen, BootSequence)


def test_core_modules_never_import_textual():
    for folder in ("src/core", "src/routers", "src/services", "src/models", "src/tools"):
        base = ROOT / folder
        if not base.exists():
            continue
        for py_file in base.rglob("*.py"):
            tree = ast.parse(py_file.read_text(encoding="utf-8"))
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    for alias in node.names:
                        assert not alias.name.startswith("textual"), f"Forbidden textual import in {py_file}"
                elif isinstance(node, ast.ImportFrom):
                    mod = node.module or ""
                    assert not mod.startswith("textual"), f"Forbidden textual import in {py_file}"
