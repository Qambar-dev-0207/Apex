"""Phase 4 verification: WORK widgets & silence-by-default rules."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.ui.app import ApexHudApp
from src.ui.events import (
    CompassProgress,
    EventBus,
    McpServerStatus,
    MemoryEvent,
    SwarmAgentUpdate,
    TaskGraphUpdated,
    TelemetryTick,
    TokenStream,
    VoiceLevel,
)
from src.ui.widgets.code_compass_panel import CodeCompassPanel
from src.ui.widgets.mcp_status import McpStatus
from src.ui.widgets.memory_activity import MemoryActivity
from src.ui.widgets.reasoning_stream import ReasoningStream
from src.ui.widgets.swarm_panel import SwarmPanel
from src.ui.widgets.task_dag import TaskDagView
from src.ui.widgets.telemetry_panel import TelemetryPanel
from src.ui.widgets.voice_waveform import VoiceWaveform


@pytest.mark.asyncio
async def test_phase4_widgets_consume_and_render_events():
    bus = EventBus()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, start_in_work=True, no_anim=True)
    async with app.run_test(size=(150, 45)) as pilot:
        await pilot.pause()

        # Silence by default: optional panels hidden until active data arrives
        assert app.query_one(VoiceWaveform).display is False
        assert app.query_one(TaskDagView).display is False
        assert app.query_one(SwarmPanel).display is False
        assert app.query_one(CodeCompassPanel).display is False
        assert app.query_one(McpStatus).display is False

        # Publish Task DAG -> reveals TaskDagView
        await bus.publish(
            TaskGraphUpdated(
                action="replace",
                summary="Test graph",
                nodes=[
                    {"id": 1, "description": "Scan repo", "status": "done", "tool": "compass"},
                    {"id": 2, "description": "Run tests", "status": "running", "tool": "shell", "deps": [1]},
                ],
                edges=[(1, 2)],
            )
        )
        dag = app.query_one(TaskDagView)
        assert len(dag.nodes) == 2
        assert dag.display is True

        # Publish ReasoningStream (socratic collapsible + markdown answer)
        await bus.publish(TokenStream(delta="Checking edge cases", done=True, section="socratic"))
        await bus.publish(TokenStream(delta="```python\nprint('ok')\n```", done=True, section="answer"))
        stream = app.query_one(ReasoningStream)
        assert len(stream.entries) == 2
        assert stream.entries[0].collapsed is True
        stream.toggle_collapsible("socratic")
        assert stream.entries[0].collapsed is False

        # Telemetry always present + Swarm + Memory flash + Compass(indexing) + MCP(degraded)
        await bus.publish(
            TelemetryTick(cpu_percent=35.0, ram_percent=50.0, tokens_per_sec=44.2, session_usd=0.012, budget_usd=5.0)
        )
        assert app.query_one(TelemetryPanel).display is True

        await bus.publish(MemoryEvent(backend="cache", operation="bypass", latency_ms=1.1, similarity=0.98, bypassed_llm=True))
        mem = app.query_one(MemoryActivity)
        assert mem.cache_bypasses == 1
        assert mem.display is True

        await bus.publish(SwarmAgentUpdate(agent_name="researcher-1", role="researcher", status="running", progress=0.6))
        assert app.query_one(SwarmPanel).display is True

        await bus.publish(CompassProgress(status="indexing", files_indexed=25, total_files=50, symbols_indexed=200))
        assert app.query_one(CodeCompassPanel).display is True

        await bus.publish(McpServerStatus(server="context7", status="degraded", latency_ms=18.0, tools_count=2))
        assert app.query_one(McpStatus).display is True

        await bus.publish(VoiceLevel(connected=False, level=0.0))
        assert app.query_one(VoiceWaveform).display is False
        await pilot.pause()
