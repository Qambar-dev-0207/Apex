"""
Typed, versioned asyncio event schema & pub/sub bus for the APEX Armory HUD.

Invariant: This module MUST NEVER import `textual` or `rich` UI widgets so that
core orchestration modules can publish events without UI coupling.
"""

from __future__ import annotations

import asyncio
import inspect
import logging
import time
import uuid
from dataclasses import asdict, dataclass, field
from typing import Any, Awaitable, Callable, Dict, List, Optional, Tuple, Type, TypeVar

logger = logging.getLogger("apex.ui.events")

SCHEMA_VERSION = "1.0.0"

T = TypeVar("T", bound="ApexEvent")
HandlerFn = Callable[[Any], Any]


def _new_id() -> str:
    return uuid.uuid4().hex[:10]


@dataclass
class ApexEvent:
    """Base versioned event published on the APEX event bus."""

    version: str = SCHEMA_VERSION
    event_id: str = field(default_factory=_new_id)
    timestamp: float = field(default_factory=time.time)
    source: str = "core"
    layer_id: Optional[str] = None

    @property
    def event_type(self) -> str:
        return type(self).__name__

    def to_dict(self) -> Dict[str, Any]:
        payload = asdict(self)
        payload["event_type"] = self.event_type
        return payload


@dataclass
class AgentStateChanged(ApexEvent):
    """Published whenever the active mascot / agent cognitive state transitions."""

    state: str = "focus"
    previous_state: str = "focus"
    message: str = ""
    mood: str = "calm"
    cognitive_load: str = "low"


@dataclass
class TaskGraphUpdated(ApexEvent):
    """Published when the Task DAG is initialized, a node changes status, or edges update."""

    action: str = "replace"  # replace | node_add | node_status | edge_add | clear
    summary: str = ""
    nodes: List[Dict[str, Any]] = field(default_factory=list)
    edges: List[Tuple[int, int]] = field(default_factory=list)
    node_id: Optional[int] = None
    status: Optional[str] = None  # pending | running | done | failed | retrying | rolled-back
    output: Optional[str] = None
    error: Optional[str] = None


@dataclass
class ToolCallRequested(ApexEvent):
    """Published when a tool call requires user confirmation (approval modal)."""

    request_id: str = field(default_factory=_new_id)
    tool: str = "shell"
    action: str = "execute"
    command: str = ""
    sandboxed: bool = True
    timeout_sec: int = 20
    risk_level: str = "medium"  # low | medium | high


@dataclass
class ToolCallFinished(ApexEvent):
    """Published when any tool invocation completes or fails."""

    request_id: str = ""
    tool: str = "shell"
    action: str = "execute"
    success: bool = True
    output: str = ""
    error: str = ""
    duration_ms: float = 0.0
    sandboxed: bool = True


@dataclass
class TokenStream(ApexEvent):
    """Published for incremental LLM output, reasoning sections, or completion markers."""

    stream_id: str = field(default_factory=_new_id)
    delta: str = ""
    done: bool = False
    section: str = "answer"  # reasoning | socratic | steelman | answer | code
    model: str = ""
    role: str = "assistant"
    thinking: bool = False


@dataclass
class SwarmAgentUpdate(ApexEvent):
    """Published as specialist swarm agents (web/file/code/etc.) progress."""

    agent_name: str = "researcher-1"
    role: str = "researcher"  # researcher | file | coder | architect | critic
    status: str = "running"   # idle | running | done | error
    progress: float = 0.0     # 0.0 .. 1.0
    target: str = ""
    artifacts_count: int = 0
    round_num: int = 1


@dataclass
class MemoryEvent(ApexEvent):
    """Published on Redis working-memory writes, Chroma lookups, or semantic cache hits."""

    backend: str = "redis"    # redis | chroma | cache
    operation: str = "hit"    # hit | write | miss | bypass | prune
    latency_ms: float = 0.0
    similarity: Optional[float] = None
    detail: str = ""
    bypassed_llm: bool = False


@dataclass
class TelemetryTick(ApexEvent):
    """Published periodically or after model calls with host & token spend vitals."""

    cpu_percent: float = 0.0
    ram_percent: float = 0.0
    thermal_c: Optional[float] = None
    gpu_percent: Optional[float] = None
    throttled: bool = False
    tokens_in: int = 0
    tokens_out: int = 0
    tokens_per_sec: float = 0.0
    session_usd: float = 0.0
    budget_usd: float = 5.0
    model: str = ""
    mode: str = "DEFAULT"
    simulated: bool = False


@dataclass
class CompassProgress(ApexEvent):
    """Published during CodeCompass AST indexing or symbol query compression."""

    status: str = "ready"  # indexing | ready | query | not_connected
    files_indexed: int = 0
    total_files: int = 0
    symbols_indexed: int = 0
    raw_tokens: int = 0
    compressed_tokens: int = 0
    compression_ratio: float = 0.0  # compressed / raw (ratio < 1.0); speedup shown as raw/compressed


@dataclass
class EvolveProposal(ApexEvent):
    """Published when /evolve discovers or updates an improvement proposal."""

    proposal_id: str = field(default_factory=_new_id)
    action: str = "queued"  # queued | accepted | rejected | deferred | applied | rolled_back
    title: str = ""
    target_file: str = ""
    rationale: str = ""
    priority: int = 3
    diff_text: str = ""
    status: str = "queued"


@dataclass
class BudgetGateTriggered(ApexEvent):
    """Published when daily USD spend or LLM call limit gates execution."""

    daily_spend: float = 0.0
    budget_limit: float = 5.0
    daily_calls: int = 0
    call_limit: int = 40
    economy_forced: bool = True
    reason: str = ""


@dataclass
class McpServerStatus(ApexEvent):
    """Published on MCP server connect, heartbeat latency measurement, or disconnect."""

    server: str = ""
    status: str = "connected"  # connected | degraded | disconnected | reconnecting
    latency_ms: Optional[float] = None
    tools_count: int = 0
    detail: str = ""


@dataclass
class VoiceLevel(ApexEvent):
    """Published for VoiceLayer audio bars / wake-word detection (Phase 1 prep)."""

    level: float = 0.0
    listening: bool = False
    wake_word_detected: bool = False
    transcript: str = ""
    connected: bool = False
    simulated: bool = False


@dataclass
class ErrorEvent(ApexEvent):
    """Published on subsystem errors before/during recovery."""

    severity: str = "error"  # warn | error | critical
    source_component: str = "core"
    message: str = ""
    recoverable: bool = True
    retry_attempt: int = 0
    max_retries: int = 0


@dataclass
class RecoveredEvent(ApexEvent):
    """Published after automatic retry/failover restores service."""

    source_component: str = "core"
    recovery_ms: float = 0.0
    attempt: int = 1
    max_attempts: int = 3
    detail: str = ""


@dataclass
class BootStepEvent(ApexEvent):
    """Published by boot health probes as layers come online."""

    layer: str = ""
    status: str = "checking"  # checking | online | degraded | failed
    latency_ms: Optional[float] = None
    detail: str = ""


@dataclass
class RouterSwitchEvent(ApexEvent):
    """Published when provider router switches active brain or measures provider health/latency."""

    provider: str = ""
    model: str = ""
    active: bool = True
    health: str = "online"  # online | degraded | offline
    latency_ms: Optional[float] = None


@dataclass
class DebugLogEvent(ApexEvent):
    """Structured diagnostic event routed exclusively to the F12 DebugPane when `--debug` is set."""

    level: str = "DEBUG"
    message: str = ""


@dataclass
class LayerHealthEvent(ApexEvent):
    """Explicit real-time health/activity pulse for one of the 24 LayerGrid cells."""

    status: str = "online"  # online | degraded | offline | checking
    detail: str = ""


@dataclass
class ToastEvent(ApexEvent):
    """Published to display non-blocking notifications in ToastCenter."""

    level: str = "info"  # info | success | warn | error
    title: str = ""
    message: str = ""
    duration_sec: float = 3.5


@dataclass
class SandboxOutputEvent(ApexEvent):
    """Published for isolated sandbox stdout/stderr streaming & timeout indicator."""

    run_id: str = field(default_factory=_new_id)
    stream: str = "stdout"  # stdout | stderr | status
    text: str = ""
    elapsed_sec: float = 0.0
    timeout_sec: float = 10.0
    finished: bool = False


@dataclass
class InputSubmitted(ApexEvent):
    """Published by InputBar when user submits a prompt or slash command."""

    text: str = ""


@dataclass
class ApprovalDecision:
    """Result returned when user resolves a ToolCallRequested modal."""

    request_id: str
    decision: str  # allow | deny | edit | always
    edited_command: Optional[str] = None


EVENT_REGISTRY: Dict[str, Type[ApexEvent]] = {
    cls.__name__: cls
    for cls in (
        AgentStateChanged,
        TaskGraphUpdated,
        ToolCallRequested,
        ToolCallFinished,
        TokenStream,
        SwarmAgentUpdate,
        MemoryEvent,
        TelemetryTick,
        CompassProgress,
        EvolveProposal,
        BudgetGateTriggered,
        McpServerStatus,
        VoiceLevel,
        ErrorEvent,
        RecoveredEvent,
        BootStepEvent,
        ToastEvent,
        SandboxOutputEvent,
        InputSubmitted,
        RouterSwitchEvent,
        DebugLogEvent,
        LayerHealthEvent,
    )
}


def coerce_event(raw: Any) -> Optional[ApexEvent]:
    """
    Convert a dict or ApexEvent into a valid typed ApexEvent without crashing.
    Unknown or extra keys are ignored gracefully.
    """
    if isinstance(raw, ApexEvent):
        return raw
    if not isinstance(raw, dict):
        return None
    et = str(raw.get("event_type") or raw.get("type") or "").strip()
    cls = EVENT_REGISTRY.get(et)
    if cls is None:
        return None
    valid_fields = cls.__dataclass_fields__
    filtered = {k: v for k, v in raw.items() if k in valid_fields}
    try:
        return cls(**filtered)
    except Exception as exc:
        logger.debug("coerce_event(%s) fallback due to %s", et, exc)
        try:
            return cls()
        except Exception:
            return None


class EventBus:
    """
    Lightweight asyncio pub/sub event bus connecting APEX orchestration to UI consumers.
    """

    def __init__(self) -> None:
        self._subscribers: Dict[Type[ApexEvent], List[HandlerFn]] = {}
        self._wildcard_subscribers: List[HandlerFn] = []
        self._pending_approvals: Dict[str, asyncio.Future[ApprovalDecision]] = {}
        self._always_allowed_tools: set[str] = set()
        self.history_limit: int = 200
        self.recent_events: List[ApexEvent] = []

    def subscribe(self, event_type: Type[T], handler: HandlerFn) -> Callable[[], None]:
        """Subscribe to a specific ApexEvent subclass. Returns an unsubscribe callable."""
        bucket = self._subscribers.setdefault(event_type, [])
        if handler not in bucket:
            bucket.append(handler)

        def _unsub() -> None:
            lst = self._subscribers.get(event_type, [])
            if handler in lst:
                lst.remove(handler)

        return _unsub

    def subscribe_all(self, handler: HandlerFn) -> Callable[[], None]:
        """Subscribe to every event published on the bus. Returns an unsubscribe callable."""
        if handler not in self._wildcard_subscribers:
            self._wildcard_subscribers.append(handler)

        def _unsub() -> None:
            if handler in self._wildcard_subscribers:
                self._wildcard_subscribers.remove(handler)

        return _unsub

    async def publish(self, event: ApexEvent) -> None:
        """Publish an event to matching subscribers and wildcard listeners safely."""
        if not isinstance(event, ApexEvent):
            coerced = coerce_event(event)
            if coerced is None:
                return
            event = coerced

        self.recent_events.append(event)
        if len(self.recent_events) > self.history_limit:
            self.recent_events = self.recent_events[-self.history_limit:]

        targets: List[HandlerFn] = []
        for cls_key, handlers in list(self._subscribers.items()):
            if isinstance(event, cls_key):
                targets.extend(handlers)
        targets.extend(self._wildcard_subscribers)

        for fn in targets:
            try:
                res = fn(event)
                if inspect.isawaitable(res):
                    await res
            except Exception as exc:
                logger.warning("Event subscriber %r failed on %s: %s", fn, event.event_type, exc)

    def publish_nowait(
        self,
        event: ApexEvent,
        loop: Optional[asyncio.AbstractEventLoop] = None,
    ) -> None:
        """
        Thread-safe non-blocking publish helper for sync orchestrator hooks.
        Silently schedules `publish(event)` onto the active loop if one is running.
        """
        try:
            running = loop or asyncio.get_running_loop()
            running.create_task(self.publish(event))
        except RuntimeError:
            if loop is not None and not loop.is_closed():
                try:
                    loop.call_soon_threadsafe(lambda: asyncio.create_task(self.publish(event)))
                except Exception:
                    pass

    async def request_approval(
        self,
        *,
        tool: str,
        action: str = "execute",
        command: str = "",
        sandboxed: bool = True,
        timeout_sec: int = 20,
        risk_level: str = "medium",
    ) -> ApprovalDecision:
        """
        Publish ToolCallRequested and suspend until modal resolves (or timeout -> deny).
        """
        tool_key = f"{tool}:{action}".lower()
        if tool_key in self._always_allowed_tools:
            return ApprovalDecision(request_id="auto", decision="always")

        req = ToolCallRequested(
            tool=tool,
            action=action,
            command=command,
            sandboxed=sandboxed,
            timeout_sec=timeout_sec,
            risk_level=risk_level,
        )
        loop = asyncio.get_running_loop()
        fut: asyncio.Future[ApprovalDecision] = loop.create_future()
        self._pending_approvals[req.request_id] = fut
        await self.publish(req)
        try:
            decision = await asyncio.wait_for(fut, timeout=max(1.0, float(timeout_sec)))
            if decision.decision == "always":
                self._always_allowed_tools.add(tool_key)
            return decision
        except asyncio.TimeoutError:
            return ApprovalDecision(request_id=req.request_id, decision="deny")
        finally:
            self._pending_approvals.pop(req.request_id, None)

    def resolve_approval(
        self,
        request_id: str,
        decision: str,
        edited_command: Optional[str] = None,
    ) -> bool:
        """Resolve an awaiting approval request from the TUI modal."""
        fut = self._pending_approvals.get(request_id)
        if fut is None or fut.done():
            return False
        fut.set_result(
            ApprovalDecision(
                request_id=request_id,
                decision=decision,
                edited_command=edited_command,
            )
        )
        return True
