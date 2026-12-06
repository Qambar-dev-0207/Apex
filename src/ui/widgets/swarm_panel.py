"""
SwarmPanel: specialist worker statuses (web/file/code) with animated 8x4 pixel avatars.
"""

from __future__ import annotations

from typing import Dict, Optional

from rich.console import Group
from rich.table import Table
from rich.text import Text
from textual.widgets import Static

from src.ui.events import EventBus, SwarmAgentUpdate
from src.ui.pixel.engine import SpriteLibrary, render_grid
from src.ui.theme import get_theme


class SwarmPanel(Static):
    """Displays parallel Swarm Coordinator agent statuses and animated role avatars."""

    can_focus = True

    def __init__(
        self,
        bus: EventBus,
        *,
        sprite_library: Optional[SpriteLibrary] = None,
        theme_name: str = "armory",
        color_mode: str = "truecolor",
        reduced_motion: bool = False,
    ) -> None:
        super().__init__(id="swarm-panel", classes="hud-panel")
        self.bus = bus
        self.sprites = sprite_library or SpriteLibrary()
        self.theme_name = theme_name
        self.color_mode = color_mode
        self.reduced_motion = reduced_motion
        self.agents: Dict[str, SwarmAgentUpdate] = {}
        self._frame_tick: int = 0
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(SwarmAgentUpdate, self._on_swarm)]
        self.refresh_view(force=True)

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._dirty = True
        self.refresh_view(force=True)

    def set_reduced_motion(self, reduced: bool) -> None:
        self.reduced_motion = reduced
        self._dirty = True
        self.refresh_view(force=True)

    def _on_swarm(self, ev: SwarmAgentUpdate) -> None:
        self.agents[ev.agent_name] = ev
        self._dirty = True
        self.refresh_view()

    def tick_avatars(self) -> None:
        if self.reduced_motion or not any(a.status == "running" for a in self.agents.values()):
            return
        self._frame_tick += 1
        self._dirty = True
        self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        hdr = Text("SWARM // ", style=t.muted)
        active = sum(1 for a in self.agents.values() if a.status == "running")
        hdr.append(f"{active} ACTIVE / {len(self.agents)} TOTAL", style=f"bold {t.primary if active else t.muted}")

        if not self.agents:
            self.update(Group(hdr, Text("no swarm workers dispatched", style=t.muted)))
            return

        tbl = Table.grid(expand=True, padding=(0, 1))
        tbl.add_column(width=8)
        tbl.add_column(ratio=1)

        for name, ev in list(self.agents.items())[:4]:
            av = self.sprites.get_swarm_avatar(ev.role)
            idx = 0 if (self.reduced_motion or ev.status != "running") else (self._frame_tick % len(av.frames))
            avatar_art = render_grid(
                av.frames[idx].grid,
                color_mode=self.color_mode,
                theme_name=self.theme_name,
                ascii_fallback=av.ascii_fallback,
            )
            st_color = t.success if ev.status == "done" else (t.danger if ev.status == "error" else (t.primary if ev.status == "running" else t.muted))
            pct = int(max(0.0, min(1.0, ev.progress)) * 100)
            bar_w = 8
            filled = int(round((pct / 100.0) * bar_w))
            bar = ("#" * filled + "-" * (bar_w - filled)) if self.color_mode == "ascii" else ("█" * filled + "░" * (bar_w - filled))

            info = Text()
            info.append(f"{name}", style=f"bold {t.text}")
            info.append(f" [{ev.status}]\n", style=st_color)
            info.append(f"{bar} {pct:3d}% ({ev.artifacts_count}a)\n", style=st_color)
            info.append(f"{ev.target[:22]}", style=t.muted)
            tbl.add_row(avatar_art, info)

        self.update(Group(hdr, tbl))
