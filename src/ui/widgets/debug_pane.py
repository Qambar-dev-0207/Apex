"""
DebugPane (`F12`) for APEX Armory HUD v2.
Receives `DebugLogEvent` when `--debug` is active so `[DEBUG]` never leaks into
conversation or stdout. Hidden unless `--debug` or toggled via `F12`.
"""

from __future__ import annotations

from collections import deque
from typing import Deque

from rich.console import Group
from rich.text import Text
from textual.widgets import Static

from src.ui.events import DebugLogEvent, EventBus
from src.ui.theme import get_theme


class DebugPane(Static):
    """Collapsible bottom diagnostic drawer toggled with F12."""

    can_focus = True

    def __init__(self, bus: EventBus, *, theme_name: str = "armory", start_open: bool = False) -> None:
        super().__init__(id="debug-pane")
        self.bus = bus
        self.theme_name = theme_name
        self.start_open = start_open
        self.entries: Deque[str] = deque(maxlen=40)
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        if self.start_open:
            self.add_class("open")
        self._unsubs = [self.bus.subscribe(DebugLogEvent, self._on_debug)]
        self.refresh_view(force=True)

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._dirty = True
        self.refresh_view(force=True)

    def _on_debug(self, ev: DebugLogEvent) -> None:
        self.entries.append(f"[{ev.level}] {ev.source}: {ev.message}")
        self._dirty = True
        self.refresh_view()

    def clear(self) -> None:
        self.entries.clear()
        self._dirty = True
        self.refresh_view(force=True)

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)
        hdr = Text("DEBUG LOG (F12 to toggle)", style=f"bold {t.accent}", no_wrap=True)
        if not self.entries:
            self.update(Group(hdr, Text("no debug events recorded.", style=t.muted)))
            return
        lines = [hdr] + [Text(line, style=t.text_secondary, no_wrap=True, overflow="ellipsis") for line in list(self.entries)[-6:]]
        self.update(Group(*lines))
