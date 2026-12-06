"""
CodeCompassPanel: AST indexing progress bar, symbols indexed, and compression Nx pill.
"""

from __future__ import annotations

from typing import Optional

from rich.console import Group
from rich.text import Text
from textual.widgets import Static

from src.ui.events import CompassProgress, EventBus
from src.ui.theme import get_theme


class CodeCompassPanel(Static):
    """Displays CodeCompass AST indexing stats and prompt-compression multiplier."""

    can_focus = True

    def __init__(self, bus: EventBus, *, theme_name: str = "armory", ascii_mode: bool = False) -> None:
        super().__init__(id="compass-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.ascii_mode = ascii_mode
        self.latest: Optional[CompassProgress] = None
        self.compact_summary: bool = False
        self._dirty: bool = True
        self._unsubs = []
        self.display = False

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(CompassProgress, self._on_compass)]
        self.refresh_view(force=True)

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._dirty = True
        self.refresh_view(force=True)

    def _on_compass(self, ev: CompassProgress) -> None:
        self.latest = ev
        self._dirty = True
        self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        if self.latest is None or self.latest.status != "indexing":
            self.display = False
            self.update("")
            return
        self.display = True

        ev = self.latest
        hdr = Text("COMPASS ", style=t.muted, no_wrap=True)
        hdr.append(f"{ev.files_indexed}/{ev.total_files}", style=t.text)
        if self.compact_summary:
            self.update(hdr)
            return

        total = max(1, ev.total_files)
        pct = min(1.0, max(0.0, ev.files_indexed / total))
        filled = int(round(pct * 10))
        bar = ("#" * filled + "-" * (10 - filled)) if self.ascii_mode else ("█" * filled + "░" * (10 - filled))
        self.update(Group(hdr, Text(f"{bar} {ev.symbols_indexed} sym", style=t.primary, no_wrap=True)))
