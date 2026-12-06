"""
MemoryActivity for APEX Armory HUD v2: compact right-rail Redis/Chroma hit latency
and green flash on semantic cache hit (`MEM hit 41ms`).
"""

from __future__ import annotations

from collections import deque
from typing import Deque, Optional

from rich.console import Group
from rich.text import Text
from textual.widgets import Static

from src.ui.events import EventBus, MemoryEvent
from src.ui.glyphs import CHECK, g
from src.ui.theme import get_theme


class MemoryActivity(Static):
    """Displays Redis/Chroma hit latencies and cache-bypass flashes."""

    can_focus = True

    def __init__(self, bus: EventBus, *, theme_name: str = "armory", ascii_mode: bool = False) -> None:
        super().__init__(id="memory-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.ascii_mode = ascii_mode
        self.redis_hits: int = 0
        self.redis_writes: int = 0
        self.chroma_hits: int = 0
        self.cache_bypasses: int = 0
        self.last_event: Optional[MemoryEvent] = None
        self.recent: Deque[str] = deque(maxlen=3)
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
        elif backend == "chroma" and op == "hit":
            self.chroma_hits += 1
        if op in ("bypass", "hit") or ev.bypassed_llm:
            if op == "bypass" or ev.bypassed_llm:
                self.cache_bypasses += 1
            self._flash_ticks = 4
        self.recent.appendleft(f"{backend}:{op} {ev.latency_ms:.0f}ms")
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

        line1 = Text(no_wrap=True)
        line1.append("MEM ", style=f"bold {t.text}")
        if self.last_event is None:
            line1.append("standby", style=t.muted)
            self.update(Group(line1))
            return

        if self._flash_ticks > 0:
            line1.append(
                f"{g(CHECK, self.ascii_mode)} hit {self.last_event.latency_ms:.0f}ms",
                style=f"bold {t.success}",
            )
            if self.last_event.bypassed_llm:
                line1.append(" BYPASS", style=f"bold {t.success}")
        else:
            line1.append(
                f"{self.last_event.backend} {self.last_event.operation} {self.last_event.latency_ms:.0f}ms",
                style=t.text_secondary,
            )

        line2 = Text(
            f"R:{self.redis_hits}  V:{self.chroma_hits}  B:{self.cache_bypasses}",
            style=t.muted,
            no_wrap=True,
        )
        self.update(Group(line1, line2))
