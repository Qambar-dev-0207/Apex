"""
Scripted offline session simulator for the APEX Armory HUD.

Replays a realistic full-lifecycle session over EventBus without requiring
API keys, Redis, ChromaDB, or live LLM endpoints.

Usage:
    python -m src.ui.dev.simulator              # Launch full interactive TUI in demo mode
    python -m src.ui.dev.simulator --headless   # Run scripted events headlessly & exit
"""

from __future__ import annotations

import argparse
import asyncio
import math
import time
from typing import Optional

from src.ui.events import (
    AgentStateChanged,
    BootStepEvent,
    BudgetGateTriggered,
    CompassProgress,
    ErrorEvent,
    EvolveProposal,
    EventBus,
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
    VoiceLevel,
)


async def run_boot_simulation(bus: EventBus, speed: float = 1.0) -> None:
    """Emit realistic layer boot checks without blocking."""
    layers = [
        ("Redis Working Mem", "online", 6.4, "localhost:6379 connected"),
        ("ChromaDB Vectors", "online", 28.1, "HNSW index ready"),
        ("Gemini Orchestrator", "online", 44.0, "gemini-3.8-flash"),
        ("Coding Brain", "online", 31.2, "qwen/qwen3.8-27b (sim)"),
        ("MCP Bridge", "degraded", 112.0, "1 server slow (sim)"),
        ("Sandbox Executor", "online", 4.1, "isolated subprocess"),
        ("Telemetry SQLite", "online", 2.8, ".apex/predictor.db"),
        ("Voice Waveform", "degraded", 0.0, "simulated audio stub"),
    ]
    for name, st, ms, detail in layers:
        await bus.publish(BootStepEvent(layer=name, status="checking", detail="probing..."))
        await asyncio.sleep(0.06 / max(0.2, speed))
        await bus.publish(BootStepEvent(layer=name, status=st, latency_ms=ms, detail=detail))


async def run_demo_scenario(
    bus: EventBus,
    *,
    duration_sec: float = 60.0,
    speed: float = 1.0,
    loop_forever: bool = False,
    auto_approve_modals: bool = True,
) -> None:
    """
    Drive a full scripted APEX session across every widget and mascot state.
    Runs safely under CI (`duration_sec=5, speed=10`) or interactive 60s soak tests.
    """
    start = time.monotonic()
    cycle = 0

    async def _sleep(sec: float) -> bool:
        await asyncio.sleep(sec / max(0.2, speed))
        if not loop_forever and (time.monotonic() - start) >= duration_sec:
            return False
        return True

    await run_boot_simulation(bus, speed=speed)

    # Start background telemetry / voice / MCP heartbeat
    async def _vitals_loop() -> None:
        tick = 0
        while loop_forever or (time.monotonic() - start) < duration_sec:
            cpu = 22.0 + 18.0 * abs(math.sin(tick * 0.45))
            ram = 54.0 + 6.0 * math.sin(tick * 0.2)
            thermal = 58.0 + 8.0 * abs(math.sin(tick * 0.3))
            throttled = cpu > 88.0
            await bus.publish(
                TelemetryTick(
                    cpu_percent=round(cpu, 1),
                    ram_percent=round(ram, 1),
                    thermal_c=round(thermal, 1),
                    gpu_percent=round(18.0 + 12.0 * abs(math.cos(tick * 0.4)), 1),
                    throttled=throttled,
                    tokens_in=420 + tick * 65,
                    tokens_out=180 + tick * 92,
                    tokens_per_sec=round(94.0 + 25.0 * abs(math.sin(tick * 0.7)), 1),
                    session_usd=round(0.0012 + tick * 0.0004, 4),
                    budget_usd=5.00,
                    model="qwen/qwen3.8-27b",
                    mode="GENIUS",
                    simulated=True,
                )
            )
            level = abs(math.sin(tick * 0.9)) * 0.75
            await bus.publish(
                VoiceLevel(
                    level=round(level, 2),
                    listening=(tick % 12 < 6),
                    wake_word_detected=(tick % 12 == 1),
                    transcript="audit memory cache & optimize router" if tick % 12 == 2 else "",
                    connected=False,
                    simulated=True,
                )
            )
            if tick % 4 == 0:
                await bus.publish(
                    McpServerStatus(
                        server="github-mcp",
                        status="connected",
                        latency_ms=round(24.0 + 8.0 * math.sin(tick), 1),
                        tools_count=14,
                        detail="stdio active (sim)",
                    )
                )
                await bus.publish(
                    McpServerStatus(
                        server="postgres-local",
                        status="degraded" if (tick % 8 == 4) else "connected",
                        latency_ms=148.0 if (tick % 8 == 4) else 19.5,
                        tools_count=6,
                        detail="slow probe" if (tick % 8 == 4) else "healthy",
                    )
                )
            tick += 1
            await asyncio.sleep(0.5 / max(0.2, speed))

    vitals_task = asyncio.create_task(_vitals_loop())

    try:
        while loop_forever or (time.monotonic() - start) < duration_sec:
            cycle += 1

            # 1. Idle -> Thinking + Socratic + Steelman + Memory prefetch
            await bus.publish(
                AgentStateChanged(
                    state="thinking",
                    previous_state="focus",
                    message=f"[sim #{cycle}] Decomposing goal + speculative prefetch...",
                    mood="focused",
                    cognitive_load="medium",
                )
            )
            await bus.publish(
                MemoryEvent(
                    backend="cache",
                    operation="hit" if cycle % 2 == 0 else "miss",
                    latency_ms=41.0 if cycle % 2 == 0 else 18.0,
                    similarity=0.94 if cycle % 2 == 0 else 0.62,
                    detail="cache hit, 41ms, LLM bypassed" if cycle % 2 == 0 else "semantic cache miss",
                    bypassed_llm=(cycle % 2 == 0),
                )
            )
            await bus.publish(
                MemoryEvent(
                    backend="chroma",
                    operation="hit",
                    latency_ms=29.4,
                    similarity=0.91,
                    detail="Retrieved 3 prior router snapshots",
                )
            )
            await bus.publish(
                MemoryEvent(
                    backend="redis",
                    operation="write",
                    latency_ms=3.1,
                    detail="Saved session turn context",
                )
            )

            # CodeCompass progressive indexing
            for step_i, files_cnt in enumerate((18, 42, 70), start=1):
                raw_tok = files_cnt * 640
                comp_tok = max(1, int(raw_tok / 16.4))
                await bus.publish(
                    CompassProgress(
                        status="indexing" if step_i < 3 else "ready",
                        files_indexed=files_cnt,
                        total_files=70,
                        symbols_indexed=files_cnt * 11,
                        raw_tokens=raw_tok,
                        compressed_tokens=comp_tok,
                        compression_ratio=round(comp_tok / raw_tok, 4),
                    )
                )
                if not await _sleep(0.25):
                    return

            # Stream thinking + Socratic + Steelman + answer + code block
            stream_id = f"sim-stream-{cycle}"
            await bus.publish(TokenStream(stream_id=stream_id, delta="", section="reasoning", thinking=True, model="gemini-3.8-flash"))
            if not await _sleep(0.35):
                return

            for chunk in (
                "Assumed cache eviction respects project namespace isolation.\n",
                "Risk: concurrent TaskGroup writes without lock guard.\n",
            ):
                await bus.publish(TokenStream(stream_id=stream_id, delta=chunk, section="socratic", model="gemini-3.8-flash"))
                if not await _sleep(0.18):
                    return

            await bus.publish(
                TokenStream(
                    stream_id=stream_id,
                    delta="Counter-argument: a read-through in-memory LRU outperforms remote Redis round-trips on local runs.\n",
                    section="steelman",
                    model="gemini-3.8-flash",
                )
            )
            if not await _sleep(0.25):
                return

            # 2. Task DAG setup + execution across states
            nodes = [
                {"id": 1, "action": "code_compass:scan", "tool": "code_compass", "status": "running", "dependencies": []},
                {"id": 2, "action": "research:patterns", "tool": "research_swarm", "status": "pending", "dependencies": [1]},
                {"id": 3, "action": "harness:edit", "tool": "filesystem", "status": "pending", "dependencies": [1, 2]},
                {"id": 4, "action": "sandbox:pytest", "tool": "shell", "status": "pending", "dependencies": [3]},
            ]
            edges = [(1, 2), (1, 3), (2, 3), (3, 4)]
            await bus.publish(
                TaskGraphUpdated(
                    action="replace",
                    summary="Harden cache isolation & verify with pytest",
                    nodes=nodes,
                    edges=edges,
                )
            )
            await bus.publish(AgentStateChanged(state="analyzing", previous_state="thinking", message="Scanning AST symbols (70 files)..."))
            if not await _sleep(0.45):
                return

            await bus.publish(TaskGraphUpdated(action="node_status", node_id=1, status="done", output="770 symbols indexed (16.4x compressed)"))
            await bus.publish(TaskGraphUpdated(action="node_status", node_id=2, status="running"))
            await bus.publish(AgentStateChanged(state="coding", previous_state="analyzing", message="Swarm analyzing optimization paths..."))

            # Swarm parallel agent progression
            swarm_steps = [
                ("web-researcher", "researcher", 0.45, "https://docs.python.org/3/library/asyncio-task.html", 1),
                ("ast-mapper", "file", 0.70, "src/services/memory.py:ResponseCache", 2),
                ("qwen-coder", "coder", 0.55, "src/core/harness.py:_verify", 1),
            ]
            for name, role, prog, target, art in swarm_steps:
                await bus.publish(SwarmAgentUpdate(agent_name=name, role=role, status="running", progress=prog, target=target, artifacts_count=art, round_num=1))
            if not await _sleep(0.5):
                return
            for name, role, _, target, art in swarm_steps:
                await bus.publish(SwarmAgentUpdate(agent_name=name, role=role, status="done", progress=1.0, target=target, artifacts_count=art + 1, round_num=1))

            await bus.publish(TaskGraphUpdated(action="node_status", node_id=2, status="done", output="Produced 5 Knowledge Artifacts"))
            await bus.publish(TaskGraphUpdated(action="node_status", node_id=3, status="running"))
            await bus.publish(AgentStateChanged(state="building", previous_state="coding", message="Applying atomic edit patch..."))

            # Answer + syntax-highlighted code snippet streaming
            answer_md = (
                "### Synthesis Ready\n"
                "Isolated `ResponseCache` namespace keys per workspace and verified edge concurrency.\n\n"
                "```python\n"
                "async def lookup_cached(key: str, ns: str) -> Optional[str]:\n"
                "    return await cache.get(f'{ns}:{key}')\n"
                "```\n"
            )
            for i in range(0, len(answer_md), 36):
                await bus.publish(TokenStream(stream_id=stream_id, delta=answer_md[i:i + 36], section="answer", model="qwen/qwen3.8-27b"))
                if not await _sleep(0.08):
                    return
            await bus.publish(TokenStream(stream_id=stream_id, delta="", done=True, section="answer", model="qwen/qwen3.8-27b"))

            # Tool approval + Sandbox stream + Error -> Healing -> Recovery
            if auto_approve_modals:
                async def _auto_ok() -> None:
                    await asyncio.sleep(0.18 / max(0.2, speed))
                    for req_id in list(bus._pending_approvals.keys()):
                        bus.resolve_approval(req_id, "allow")

                asyncio.create_task(_auto_ok())
                dec = await bus.request_approval(
                    tool="shell",
                    action="execute",
                    command="python -m pytest tests/test_memory_system.py -q",
                    sandboxed=True,
                    timeout_sec=5,
                    risk_level="low",
                )
            else:
                dec = type("D", (), {"decision": "allow"})()

            await bus.publish(TaskGraphUpdated(action="node_status", node_id=3, status="done", output="Patched memory namespace"))
            await bus.publish(TaskGraphUpdated(action="node_status", node_id=4, status="running"))

            await bus.publish(SandboxOutputEvent(run_id=f"sbx-{cycle}", stream="stdout", text="running pytest tests/test_memory_system.py...\n", elapsed_sec=0.4, timeout_sec=10.0))
            await bus.publish(SandboxOutputEvent(run_id=f"sbx-{cycle}", stream="stderr", text="WARNING: redis unreachable, failing over to disk store\n", elapsed_sec=0.9, timeout_sec=10.0))

            # Simulate transient error -> alert -> healing -> recovered!
            await bus.publish(AgentStateChanged(state="alert", previous_state="building", message="Transient Redis socket reset; initiating self-heal"))
            await bus.publish(ErrorEvent(severity="warn", source_component="RedisManager", message="Connection reset — activating disk fallback retry 1/3", recoverable=True, retry_attempt=1, max_retries=3))
            await bus.publish(TaskGraphUpdated(action="node_status", node_id=4, status="retrying", error="Retry 1/3"))
            if not await _sleep(0.35):
                return

            await bus.publish(AgentStateChanged(state="healing", previous_state="alert", message="Self-healing: disk fallback active (retry 1 of 3)"))
            if not await _sleep(0.4):
                return

            await bus.publish(RecoveredEvent(source_component="RedisManager", recovery_ms=48.2, attempt=1, max_attempts=3, detail="Restored via local JSON mirror"))
            await bus.publish(SandboxOutputEvent(run_id=f"sbx-{cycle}", stream="stdout", text="37 passed in 1.12s\n", elapsed_sec=1.5, timeout_sec=10.0, finished=True))
            await bus.publish(ToolCallFinished(request_id=getattr(dec, "request_id", ""), tool="shell", action="execute", success=True, output="37 passed", duration_ms=1120.0, sandboxed=True))
            await bus.publish(TaskGraphUpdated(action="node_status", node_id=4, status="done", output="37 passed"))

            # /evolve proposal + evolving state + toast
            await bus.publish(AgentStateChanged(state="evolving", previous_state="healing", message="Evaluating KnowledgeForge proposal fp_4a91c2..."))
            await bus.publish(
                EvolveProposal(
                    proposal_id=f"fp_{cycle:04d}",
                    action="queued",
                    title="Cache key prefix hashing speedup",
                    target_file="src/services/memory.py",
                    rationale="Reduces Chroma metadata lookup overhead by 14%",
                    priority=2,
                    diff_text=(
                        "--- a/src/services/memory.py\n"
                        "+++ b/src/services/memory.py\n"
                        "@@ -201,1 +201,2 @@\n"
                        "-    key = f'{project}:{prompt}'\n"
                        "+    key = _fast_ns_hash(project, prompt)\n"
                    ),
                    status="queued",
                )
            )
            await bus.publish(ToastEvent(level="success", title="Verification Passed", message="Cycle complete — 37/37 tests green."))
            await bus.publish(AgentStateChanged(state="happy", previous_state="evolving", message="Mission complete. Monitoring telemetry."))

            if cycle % 3 == 0:
                await bus.publish(
                    BudgetGateTriggered(
                        daily_spend=4.85,
                        budget_limit=5.00,
                        daily_calls=38,
                        call_limit=40,
                        economy_forced=False,
                        reason="Approaching daily budget threshold (sim)",
                    )
                )

            if not await _sleep(1.0):
                return
            await bus.publish(AgentStateChanged(state="sleeping", previous_state="happy", message="Idle watchdog active (sim)..."))
            if not await _sleep(0.8):
                return
    finally:
        vitals_task.cancel()
        try:
            await vitals_task
        except asyncio.CancelledError:
            pass


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="APEX Armory HUD TUI Simulator")
    parser.add_argument("--headless", action="store_true", help="Run scripted simulator without launching UI")
    parser.add_argument("--duration", type=float, default=60.0, help="Scenario duration in seconds (headless or timed)")
    parser.add_argument("--speed", type=float, default=1.0, help="Time acceleration factor")
    parser.add_argument("--no-anim", action="store_true", help="Disable HUD animations")
    parser.add_argument("--ascii", action="store_true", help="Use pure ASCII fallback rendering")
    args = parser.parse_args(argv)

    bus = EventBus()
    if args.headless:
        asyncio.run(run_demo_scenario(bus, duration_sec=args.duration, speed=args.speed, loop_forever=False))
        print(f"Simulated {len(bus.recent_events)} events cleanly.")
        return 0

    try:
        from src.ui.app import run_tui
    except ImportError as exc:
        print(f"TUI shell not yet available ({exc}); run with --headless.")
        return 1

    asyncio.run(
        run_tui(
            bus=bus,
            simulator=True,
            no_anim=args.no_anim,
            ascii_mode=args.ascii,
            sim_duration=args.duration,
            sim_speed=args.speed,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
