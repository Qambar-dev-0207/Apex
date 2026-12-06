"""Phase 5 verification: ToolCallApproval modal, SandboxLog, EvolvePanel, ToastCenter, ErrorBanner."""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.ui.app import ApexHudApp
from src.ui.events import (
    ErrorEvent,
    EventBus,
    EvolveProposal,
    RecoveredEvent,
    SandboxOutputEvent,
    ToastEvent,
    ToolCallFinished,
)
from src.ui.widgets.error_banner import ErrorBanner
from src.ui.widgets.evolve_panel import EvolvePanel
from src.ui.widgets.reasoning_stream import ReasoningStream
from src.ui.widgets.sandbox_log import SandboxLog
from src.ui.widgets.toast_center import ToastCenter
from src.ui.widgets.tool_approval import ToolCallApproval


@pytest.mark.asyncio
async def test_phase5_approval_modal_sandbox_evolve_toast_and_error_banner():
    bus = EventBus()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, start_in_work=True)
    async with app.run_test(size=(160, 52)) as pilot:
        await pilot.pause()

        # 1. ErrorBanner visible on error, switches to recovered
        banner = app.query_one(ErrorBanner)
        await bus.publish(ErrorEvent(severity="error", source_component="RedisManager", message="Socket reset"))
        await pilot.pause()
        assert banner.has_class("visible")
        await bus.publish(RecoveredEvent(source_component="RedisManager", recovery_ms=42.0, detail="Disk fallback"))
        await pilot.pause()
        assert banner.has_class("recovered")

        # 2. ToastCenter displays ToastEvent
        await bus.publish(ToastEvent(level="info", title="HUD", message="Test toast", duration_sec=2.0))
        await pilot.pause()
        assert len(app.query_one(ToastCenter).toasts) == 1

        # 3. Inline tool row inside ReasoningStream + standalone SandboxLog compatibility
        await bus.publish(SandboxOutputEvent(run_id="r1", stream="stdout", text="running pytest\n", elapsed_sec=0.5, timeout_sec=10.0))
        await bus.publish(ToolCallFinished(request_id="req1", tool="shell", action="execute", success=True, output="passed", duration_ms=500.0))
        await pilot.pause()
        assert len(app.query_one(ReasoningStream).tool_rows) >= 1
        sbx = SandboxLog(bus)
        sbx._on_output(SandboxOutputEvent(run_id="r2", stream="stdout", text="ok\n", elapsed_sec=0.2, timeout_sec=5.0))
        assert len(sbx.lines) >= 1

        # 4. EvolvePanel queues and resolves decision
        await bus.publish(
            EvolveProposal(
                proposal_id="fp_01",
                action="queued",
                title="Optimize lookup",
                target_file="src/services/memory.py",
                diff_text="- a\n+ b",
            )
        )
        await pilot.pause()
        evo = app.query_one(EvolvePanel)
        evo.decide_current("accepted")
        await pilot.pause()
        assert evo.proposals["fp_01"].status == "accepted"

        # 5. ToolCallApproval modal opens on request_approval & resolves on key `y`
        req_task = asyncio.create_task(
            bus.request_approval(
                tool="shell",
                action="execute",
                command="echo ok",
                sandboxed=True,
                timeout_sec=10,
                risk_level="medium",
            )
        )
        await pilot.pause()
        assert isinstance(app.screen, ToolCallApproval)
        await pilot.press("y")
        decision = await req_task
        assert decision.decision == "allow"
