"""
Thin non-invasive `EngineEventBridge` connecting `APEXEngine` to the TUI `EventBus`
without rewriting orchestrator internals or importing Textual in core modules.
"""

from __future__ import annotations

import asyncio
import functools
import io
import os
import time
from typing import Any, Optional

from rich.console import Console

from src.ui.adapters.telemetry_poller import TelemetryPoller
from src.ui.app import ApexHudApp
from src.ui.events import (
    AgentStateChanged,
    BootStepEvent,
    CompassProgress,
    DebugLogEvent,
    ErrorEvent,
    EventBus,
    EvolveProposal,
    McpServerStatus,
    MemoryEvent,
    RecoveredEvent,
    RouterSwitchEvent,
    TaskGraphUpdated,
    ToastEvent,
    TokenStream,
    ToolCallFinished,
    VoiceLevel,
)


def _capture_console() -> tuple[Console, io.StringIO]:
    buf = io.StringIO()
    con = Console(file=buf, force_terminal=False, color_system=None, width=100)
    return con, buf


class EngineEventBridge:
    """Bridges an `APEXEngine` instance into `EventBus` events cleanly."""

    def __init__(self, engine: Any, bus: EventBus, *, debug_mode: bool = False) -> None:
        self.engine = engine
        self.bus = bus
        self.debug_mode = debug_mode
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._hooked: bool = False
        self._turn_lock = asyncio.Lock()
        self.poller = TelemetryPoller(bus, engine=engine, interval_sec=1.0)

    def _emit(self, event: Any) -> None:
        self.bus.publish_nowait(event, loop=self._loop)

    def install_hooks(self) -> None:
        """Attach non-invasive observers to initialized engine subsystems."""
        if self._hooked:
            return
        self._hooked = True
        try:
            self._loop = asyncio.get_running_loop()
        except RuntimeError:
            self._loop = None

        # Redirect engine console to avoid corrupting Textual alternate screen
        cap_console, _ = _capture_console()
        self.engine.console = cap_console
        for attr in ("parallel_executor", "assembler", "learning_manager", "think_partner", "swarm"):
            sub = getattr(self.engine, attr, None)
            if sub is not None and hasattr(sub, "console"):
                sub.console = cap_console

        # Hook ParallelExecutor.run for live Task DAG & Tool completion updates
        pe = getattr(self.engine, "parallel_executor", None)
        if pe is not None and hasattr(pe, "run"):
            orig_run = pe.run

            @functools.wraps(orig_run)
            async def _wrapped_run(plan: Any, *args: Any, **kwargs: Any) -> Any:
                nodes = []
                edges = []
                steps = getattr(plan, "steps", None) or getattr(plan, "nodes", None) or []
                for idx, st in enumerate(steps, start=1):
                    nid = getattr(st, "id", idx)
                    deps = list(getattr(st, "dependencies", None) or getattr(st, "deps", None) or [])
                    nodes.append(
                        {
                            "id": nid,
                            "description": str(getattr(st, "description", getattr(st, "goal", f"Step {nid}")))[:48],
                            "tool": str(getattr(st, "tool", "auto")),
                            "status": "running",
                            "deps": deps,
                        }
                    )
                    for d in deps:
                        edges.append((int(d), int(nid)))
                if nodes:
                    self._emit(
                        TaskGraphUpdated(
                            action="replace",
                            summary=str(getattr(plan, "summary", "Execution Plan"))[:60],
                            nodes=nodes,
                            edges=edges,
                            source="parallel_executor",
                        )
                    )
                self._emit(AgentStateChanged(state="building", previous_state="thinking", message="executing DAG"))
                t0 = time.perf_counter()
                try:
                    result = await orig_run(plan, *args, **kwargs)
                    ms = (time.perf_counter() - t0) * 1000.0
                    for node in nodes:
                        self._emit(TaskGraphUpdated(action="node_status", node_id=node["id"], status="done"))
                    self._emit(ToolCallFinished(tool="executor", action="dag_run", success=True, output=f"{len(nodes)} steps", duration_ms=ms))
                    return result
                except Exception as exc:
                    ms = (time.perf_counter() - t0) * 1000.0
                    self._emit(ToolCallFinished(tool="executor", action="dag_run", success=False, error=str(exc), duration_ms=ms))
                    self._emit(ErrorEvent(severity="error", source_component="ParallelExecutor", message=str(exc)))
                    raise

            pe.run = _wrapped_run

        # Report initial Compass, MCP, and Voice status cleanly (no fake data)
        compass = getattr(self.engine, "code_compass", None)
        if compass is not None:
            idx_data = getattr(compass, "index", None) or {}
            files_count = len(idx_data.get("files", {})) if isinstance(idx_data, dict) else 0
            symbols_count = len(idx_data.get("symbols", {})) if isinstance(idx_data, dict) else 0
            self._emit(
                CompassProgress(
                    status="ready" if files_count > 0 else "not_connected",
                    files_indexed=files_count,
                    total_files=files_count,
                    symbols_indexed=symbols_count,
                    source="code_compass",
                )
            )

        mcp = getattr(self.engine, "mcp_client", None)
        if mcp is not None and hasattr(mcp, "sessions"):
            for srv_name in getattr(mcp, "sessions", {}).keys():
                self._emit(McpServerStatus(server=str(srv_name), status="connected", tools_count=0, source="mcp_client"))

        voice = getattr(self.engine, "voice", None)
        if voice is None:
            self._emit(VoiceLevel(connected=False, level=0.0, simulated=False, source="voice"))

    async def boot_engine(self) -> None:
        """Boot APEXEngine cleanly while streaming REAL `BootStepEvent` health probes."""
        await self.bus.publish(BootStepEvent(layer="Boot kernel", status="checking", layer_id="L19"))
        try:
            stage_layer = {
                "Mounting MCP bridge": "L4",
                "Booting Reflex scout": "L1",
                "Loading memory layer": "L2",
                "Indexing workspace": "L24",
                "Linking codebase": "L13",
                "Wiring brains": "L3",
                "Spawning parallel": "L4",
                "Building code compass": "L13",
                "Calibrating think": "L17",
            }

            async def _on_stage(label: str) -> None:
                lid = next((v for k, v in stage_layer.items() if k in label), "L1")
                await self.bus.publish(BootStepEvent(layer=label[:24], status="online", detail=label, layer_id=lid))

            await self.engine.load_system(progress=_on_stage)

            # Real subsystem health verification (never fake 100%)
            mem = getattr(self.engine, "memory_manager", None)
            if mem is not None:
                redis_ok = bool(getattr(getattr(mem, "redis", None), "is_active", False))
                await self.bus.publish(
                    BootStepEvent(
                        layer="Redis",
                        status="online" if redis_ok else "degraded",
                        layer_id="L2",
                        detail="connected" if redis_ok else "disk fallback active",
                    )
                )
                chroma_ok = getattr(getattr(mem, "chroma", None), "collection", None) is not None
                await self.bus.publish(
                    BootStepEvent(
                        layer="Chroma",
                        status="online" if chroma_ok else "degraded",
                        layer_id="L12",
                        detail="vectors online" if chroma_ok else "vectors degraded",
                    )
                )

            has_gem = getattr(self.engine, "gemini_client", None) is not None
            await self.bus.publish(
                RouterSwitchEvent(
                    provider="gemini",
                    model="Gemini 3.1 Pro",
                    active=has_gem,
                    health="online" if has_gem else "degraded",
                    layer_id="L3",
                )
            )
            await self.bus.publish(BootStepEvent(layer="Boot kernel", status="online", layer_id="L19"))

            cwd = os.getcwd()
            folder_name = os.path.basename(cwd)
            if hasattr(self.engine, "workspace"):
                existing = next((p for p in self.engine.workspace.projects.values() if p.root_dir == cwd), None)
                if existing:
                    self.engine.workspace.set_active(existing.name)
                else:
                    self.engine.workspace.create_project(
                        name=folder_name,
                        description=f"Auto-detected project in {cwd}",
                        root_dir=cwd,
                        goals=["Autonomous Exploration"],
                    )
                await asyncio.to_thread(self.engine.workspace.scan_local_files, folder_name)

            self.install_hooks()
            self.poller.start()
            await self.bus.publish(
                AgentStateChanged(state="connected", previous_state="focus", message="APEX OS online")
            )
        except Exception as exc:
            await self.bus.publish(BootStepEvent(layer="Boot kernel", status="failed", detail=str(exc)))
            await self.bus.publish(ErrorEvent(severity="critical", source_component="APEXEngine", message=str(exc)))

    async def handle_prompt(self, user_input: str) -> None:
        """Execute a user turn cleanly inside `APEXEngine`, streaming captured output to HUD."""
        async with self._turn_lock:
            if self.debug_mode:
                await self.bus.publish(
                    DebugLogEvent(level="DEBUG", message=f"Raw input: {user_input!r}", source="input")
                )
            await self.bus.publish(AgentStateChanged(state="thinking", previous_state="focus", message=user_input[:24], layer_id="L1"))
            cap_console, buf = _capture_console()
            self.engine.console = cap_console
            t0 = time.perf_counter()
            try:
                should_continue = await self.engine.handle_user_turn(user_input)
                out_text = buf.getvalue().strip()
                if out_text:
                    await self.bus.publish(
                        TokenStream(delta=out_text + "\n", done=True, section="answer", source="engine")
                    )
                await self.bus.publish(
                    AgentStateChanged(
                        state="happy",
                        previous_state="thinking",
                        message=f"turn finished ({(time.perf_counter() - t0):.2f}s)",
                    )
                )
                if not should_continue:
                    await self.bus.publish(ToastEvent(level="info", title="Session", message="Exit requested (/quit)"))
            except Exception as exc:
                await self.bus.publish(
                    ErrorEvent(severity="error", source_component="APEXEngine", message=str(exc), recoverable=True)
                )
                await self.bus.publish(
                    AgentStateChanged(state="alert", previous_state="thinking", message=str(exc)[:36])
                )
                await self.bus.publish(
                    RecoveredEvent(source_component="APEXEngine", recovery_ms=10.0, detail="Returned cleanly to ready state")
                )

    async def shutdown(self) -> None:
        await self.poller.stop()
        mcp = getattr(self.engine, "mcp_client", None)
        if mcp is not None and hasattr(mcp, "shutdown"):
            try:
                await mcp.shutdown()
            except Exception:
                pass


async def run_live_tui(
    *,
    engine_factory: Any = None,
    no_anim: bool = False,
    ascii_mode: bool = False,
    debug_mode: bool = False,
) -> None:
    """Boot `APEXEngine` inside `EngineEventBridge` and launch `ApexHudApp`."""
    bus = EventBus()
    if engine_factory is None:
        from main import APEXEngine

        engine = APEXEngine()
    else:
        engine = engine_factory()

    bridge = EngineEventBridge(engine, bus, debug_mode=debug_mode)
    app = ApexHudApp(
        bus=bus,
        no_anim=no_anim,
        ascii_mode=ascii_mode,
        debug_mode=debug_mode,
        simulator=False,
        on_user_input=bridge.handle_prompt,
        skip_boot=False,
    )

    boot_task = asyncio.create_task(bridge.boot_engine())
    try:
        await app.run_async()
    finally:
        if not boot_task.done():
            boot_task.cancel()
        await bridge.shutdown()

    if app.exit_transcript:
        print(app.exit_transcript)
