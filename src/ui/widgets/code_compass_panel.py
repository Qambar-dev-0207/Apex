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
        self._dirty: bool = True
        self._unsubs = []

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

        hdr = Text("COMPASS // ", style=t.muted)
        if self.latest is None or self.latest.status == "not_connected":
            hdr.append("NOT INDEXED", style=t.muted)
            self.update(Group(hdr, Text("Run /compass to index AST", style=t.muted)))
            return

        ev = self.latest
        st_color = t.accent if ev.status == "indexing" else t.success
        hdr.append(ev.status.upper(), style=f"bold {st_color}")

        total = max(1, ev.total_files)
        pct = min(1.0, max(0.0, ev.files_indexed / total))
        filled = int(round(pct * 14))
        bar = ("#" * filled + "-" * (14 - filled)) if self.ascii_mode else ("█" * filled + "░" * (14 - filled))

        body = Text()
        body.append(f"{bar} {ev.files_indexed}/{ev.total_files} files\n", style=st_color)
        body.append(f"SYMBOLS {ev.symbols_indexed:,}", style=t.text)
        if ev.compressed_tokens > 0 and ev.raw_tokens > 0:
            ratio_x = ev.raw_tokens / max(1, ev.compressed_tokens)
            body.append("  |  ", style=t.muted)
            body.append(f"{ratio_x:.1f}x ", style=f"bold {t.primary}")
            body.append(f"({ev.raw_tokens}->{ev.compressed_tokens})", style=t.muted)

        self.update(Group(hdr, body))
