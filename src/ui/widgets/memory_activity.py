"""
MemoryActivity widget: Redis working-memory, Chroma vector lookups, and cache-hit flashes.
"""

from __future__ import annotations

from collections import deque
from typing import Deque, Optional

from rich.console import Group
from rich.text import Text
from textual.widgets import Static

from src.ui.events import EventBus, MemoryEvent
from src.ui.theme import get_theme


class MemoryActivity(Static):
    """Displays Redis/ChromaDB operations, hit latencies, and semantic cache LLM bypass flashes."""

    can_focus = True

    def __init__(self, bus: EventBus, *, theme_name: str = "armory") -> None:
        super().__init__(id="memory-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.redis_hits: int = 0
        self.redis_writes: int = 0
        self.chroma_hits: int = 0
        self.cache_bypasses: int = 0
        self.last_event: Optional[MemoryEvent] = None
        self.recent: Deque[str] = deque(maxlen=4)
        self._flash_ticks: int = 0
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(MemoryEvent, self._on_memory)]
        self.refresh_view(force=True)

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._dirty = True
        self.refresh_view(force=True)

    def _on_memory(self, ev: MemoryEvent) -> None:
        self.last_event = ev
        backend = ev.backend.lower()
        op = ev.operation.lower()
        if backend == "redis":
            if op == "hit":
                self.redis_hits += 1
            elif op == "write":
                self.redis_writes += 1
        elif backend == "chroma":
            if op == "hit":
                self.chroma_hits += 1
        if op == "bypass" or ev.bypassed_llm:
            self.cache_bypasses += 1
            self._flash_ticks = 4

        sim_str = f" sim={ev.similarity:.2f}" if ev.similarity is not None else ""
        self.recent.appendleft(f"{backend}:{op} {ev.latency_ms:.1f}ms{sim_str}")
        self._dirty = True
        self.refresh_view()

    def tick_decay(self) -> None:
        if self._flash_ticks > 0:
            self._flash_ticks -= 1
            self._dirty = True
            self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        hdr = Text("MEMORY // ", style=t.muted)
        hdr.append("REDIS + CHROMA\n", style=f"bold {t.primary}")

        stats = Text()
        stats.append(f"R.HIT {self.redis_hits}  R.WR {self.redis_writes}  V.HIT {self.chroma_hits}  BYP ", style=t.text)
        stats.append(f"{self.cache_bypasses}\n", style=f"bold {t.success}")

        items = [hdr, stats]
        if self._flash_ticks > 0:
            items.append(Text("[CACHE HIT] BYPASSED LLM", style=f"bold reverse {t.success}"))
        elif self.last_event is not None:
            items.append(Text(f"last: {self.last_event.detail[:32]}", style=t.muted))
        else:
            items.append(Text("awaiting memory lookups...", style=t.muted))

        for row in list(self.recent)[:3]:
            items.append(Text(f"  {row}", style=t.muted))

        self.update(Group(*items))
