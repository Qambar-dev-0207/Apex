"""
McpStatus widget: connected MCP servers, tool counts, and heartbeat latencies.
"""

from __future__ import annotations

from typing import Dict

from rich.console import Group
from rich.text import Text
from textual.widgets import Static

from src.ui.events import EventBus, McpServerStatus
from src.ui.theme import get_theme


class McpStatus(Static):
    """Displays registered MCP servers, connectivity badges, and latency."""

    can_focus = True

    def __init__(self, bus: EventBus, *, theme_name: str = "armory", ascii_mode: bool = False) -> None:
        super().__init__(id="mcp-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.ascii_mode = ascii_mode
        self.servers: Dict[str, McpServerStatus] = {}
        self._dirty: bool = True
        self._unsubs = []
        self.display = False

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(McpServerStatus, self._on_status)]
        self.refresh_view(force=True)

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._dirty = True
        self.refresh_view(force=True)

    def _on_status(self, ev: McpServerStatus) -> None:
        if ev.server:
            self.servers[ev.server] = ev
            self._dirty = True
            self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        troubled = {
            k: ev
            for k, ev in self.servers.items()
            if ev.status in ("degraded", "offline", "disconnected", "reconnecting", "connecting")
        }
        if not troubled:
            self.display = False
            self.update("")
            return
        self.display = True

        rows = [Text(f"MCP  {len(troubled)} ALERT", style=t.muted, no_wrap=True)]
        dot = "*" if self.ascii_mode else "●"
        for name, ev in list(troubled.items())[:2]:
            c = t.warn if ev.status in ("degraded", "reconnecting", "connecting") else t.danger
            line = Text(no_wrap=True)
            line.append(f"{dot} ", style=c)
            line.append(f"{name[:10]} {ev.status[:8]}", style=t.text_secondary)
            rows.append(line)

        self.update(Group(*rows))
