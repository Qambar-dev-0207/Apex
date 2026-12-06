"""Phase 1 verification: typed event schema, EventBus contracts, and offline simulator."""

from __future__ import annotations

import ast
import asyncio
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.ui.dev.simulator import run_boot_simulation, run_demo_scenario
from src.ui.events import (
    EVENT_REGISTRY,
    SCHEMA_VERSION,
    AgentStateChanged,
    ApexEvent,
    ApprovalDecision,
    BootStepEvent,
    BudgetGateTriggered,
    CompassProgress,
    ErrorEvent,
    EventBus,
    EvolveProposal,
    InputSubmitted,
    McpServerStatus,
    MemoryEvent,
    RecoveredEvent,
    SandboxOutputEvent,
    SwarmAgentUpdate,
    TaskGraphUpdated,
    TelemetryTick,
    ToastEvent,
    TokenStream,
    ToolCallFinished,
    ToolCallRequested,
    VoiceLevel,
    coerce_event,
)


def test_event_registry_and_roundtrip():
    assert len(EVENT_REGISTRY) >= 18
    for name, cls in EVENT_REGISTRY.items():
        ev = cls()
        assert ev.version == SCHEMA_VERSION
        assert ev.event_type == name
        raw = ev.to_dict()
        assert raw["event_type"] == name
        restored = coerce_event(raw)
        assert isinstance(restored, cls)


def test_coerce_event_malformed_and_extra_fields():
    assert coerce_event(None) is None
    assert coerce_event("invalid") is None
    assert coerce_event({}) is None
    assert coerce_event({"event_type": "DoesNotExist"}) is None

    # Extra unknown fields and missing fields must not crash
    partial = coerce_event(
        {
            "event_type": "TelemetryTick",
            "cpu_percent": 42.5,
            "unknown_extra_field": "ignored",
        }
    )
    assert isinstance(partial, TelemetryTick)
    assert partial.cpu_percent == 42.5
    assert partial.ram_percent == 0.0


@pytest.mark.asyncio
async def test_event_bus_pubsub_and_isolation():
    bus = EventBus()
    seen = []
    all_seen = []

    def sync_handler(ev: ApexEvent) -> None:
        seen.append(("sync", ev.event_type))

    async def async_handler(ev: ApexEvent) -> None:
        seen.append(("async", ev.event_type))

    def broken_handler(_ev: ApexEvent) -> None:
        raise RuntimeError("boom")

    unsub_sync = bus.subscribe(AgentStateChanged, sync_handler)
    bus.subscribe(AgentStateChanged, async_handler)
    bus.subscribe(AgentStateChanged, broken_handler)
    unsub_all = bus.subscribe_all(lambda ev: all_seen.append(ev.event_type))

    await bus.publish(AgentStateChanged(state="coding", previous_state="focus", message="writing"))
    assert ("sync", "AgentStateChanged") in seen
    assert ("async", "AgentStateChanged") in seen
    assert all_seen == ["AgentStateChanged"]

    unsub_sync()
    unsub_all()
    seen.clear()
    all_seen.clear()

    await bus.publish(TokenStream(delta="hello"))
    assert seen == []
    assert all_seen == []


@pytest.mark.asyncio
async def test_event_bus_approval_flow():
    bus = EventBus()

    async def responder():
        await asyncio.sleep(0.02)
        pending = [e for e in bus.recent_events if isinstance(e, ToolCallRequested)]
        assert len(pending) == 1
        ok = bus.resolve_approval(pending[0].request_id, "always")
        assert ok is True

    task = asyncio.create_task(responder())
    decision = await bus.request_approval(
        tool="shell",
        action="execute",
        command="echo hello",
        timeout_sec=2,
    )
    await task
    assert isinstance(decision, ApprovalDecision)
    assert decision.decision == "always"

    # Second call with same tool:action auto-approves immediately
    second = await bus.request_approval(tool="shell", action="execute", command="echo 2")
    assert second.decision == "always"
    assert second.request_id == "auto"

    # Timeout returns deny cleanly
    timed_out = await bus.request_approval(
        tool="fs",
        action="delete",
        command="rm /tmp/x",
        timeout_sec=1,
    )
    assert timed_out.decision == "deny"


@pytest.mark.asyncio
async def test_simulator_headless_emits_all_core_events():
    bus = EventBus()
    seen_types: set[str] = set()
    bus.subscribe_all(lambda ev: seen_types.add(ev.event_type))

    await run_boot_simulation(bus, speed=50.0)
    await run_demo_scenario(bus, duration_sec=2.0, speed=30.0)

    expected = {
        "BootStepEvent",
        "AgentStateChanged",
        "TaskGraphUpdated",
        "TokenStream",
        "ToolCallRequested",
        "ToolCallFinished",
        "SandboxOutputEvent",
        "SwarmAgentUpdate",
        "MemoryEvent",
        "TelemetryTick",
        "CompassProgress",
        "EvolveProposal",
        "BudgetGateTriggered",
        "McpServerStatus",
        "VoiceLevel",
        "ErrorEvent",
        "RecoveredEvent",
        "ToastEvent",
    }
    missing = expected - seen_types
    assert not missing, f"Simulator missed event types: {missing}"


def test_events_and_simulator_do_not_import_textual():
    for rel in ("src/ui/events.py", "src/ui/dev/simulator.py"):
        tree = ast.parse((ROOT / rel).read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    assert not alias.name.startswith("textual")
            elif isinstance(node, ast.ImportFrom):
                mod = node.module or ""
                assert not mod.startswith("textual")
