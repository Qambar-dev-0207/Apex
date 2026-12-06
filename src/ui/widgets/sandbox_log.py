"""
SandboxLog: live stdout/stderr streaming tool & isolated sandbox execution log.
"""

from __future__ import annotations

from collections import deque
from typing import Deque

from rich.console import Group
from rich.text import Text
from textual.containers import VerticalScroll
from textual.widgets import Static

from src.ui.events import EventBus, SandboxOutputEvent, ToolCallFinished
from src.ui.theme import get_theme


class SandboxLog(VerticalScroll):
    """Scrollable live tool & sandbox execution viewer with timeout progress."""

    can_focus = True

    def __init__(self, bus: EventBus, *, theme_name: str = "armory", ascii_mode: bool = False) -> None:
        super().__init__(id="sandbox-log-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.ascii_mode = ascii_mode
        self.lines: Deque[tuple[str, str]] = deque(maxlen=60)
        self.elapsed_sec: float = 0.0
        self.timeout_sec: float = 10.0
        self.running: bool = False
        self._body = Static("", id="sandbox-body")
        self._dirty: bool = True
        self._unsubs = []

    def compose(self):
        yield self._body

    def on_mount(self) -> None:
        self._unsubs = [
            self.bus.subscribe(SandboxOutputEvent, self._on_output),
            self.bus.subscribe(ToolCallFinished, self._on_finished),
        ]
        self.refresh_view(force=True)

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._dirty = True
        self.refresh_view(force=True)

    def clear_stream(self) -> None:
        self.lines.clear()
        self.running = False
        self.elapsed_sec = 0.0
        self._dirty = True
        self.refresh_view(force=True)

    def _on_output(self, ev: SandboxOutputEvent) -> None:
        self.elapsed_sec = ev.elapsed_sec
        self.timeout_sec = max(0.1, ev.timeout_sec)
        self.running = not ev.finished
        for raw in ev.text.splitlines():
            self.lines.append((ev.stream, raw))
        self._dirty = True
        self.refresh_view()
        self.scroll_end(animate=False)

    def _on_finished(self, ev: ToolCallFinished) -> None:
        self.running = False
        kind = "ok" if ev.success else "err"
        tag = "[OK]" if ev.success else "[FAIL]"
        self.lines.append((kind, f"{tag} {ev.tool}:{ev.action} ({ev.duration_ms:.0f}ms) {ev.output[:48]}"))
        self._dirty = True
        self.refresh_view()
        self.scroll_end(animate=False)

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        hdr = Text("TOOL & SANDBOX LOG // ", style=t.muted)
        if self.running:
            ratio = min(1.0, self.elapsed_sec / self.timeout_sec)
            filled = int(round(ratio * 10))
            bar = ("#" * filled + "-" * (10 - filled)) if self.ascii_mode else ("█" * filled + "░" * (10 - filled))
            hdr.append(f"ACTIVE [{bar}] {self.elapsed_sec:.1f}s/{self.timeout_sec:.0f}s", style=f"bold {t.accent}")
        else:
            hdr.append("IDLE", style=t.muted)

        if not self.lines:
            self._body.update(Group(hdr, Text("awaiting tool or sandbox output...", style=t.muted)))
            return

        rows = [hdr]
        for stream, line in list(self.lines)[-14:]:
            style = t.danger if stream in ("stderr", "err") else (t.success if stream == "ok" else t.text)
            rows.append(Text(line, style=style))

        self._body.update(Group(*rows))
