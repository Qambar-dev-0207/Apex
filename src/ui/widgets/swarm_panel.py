"""
SwarmPanel for APEX Armory HUD v2: compact right-rail swarm bars (`web ▓▓▓░ code ▓░░`)
plus optional 8x4 specialist avatar strip.
"""

from __future__ import annotations

from typing import Dict, Optional

from rich.console import Group
from rich.table import Table
from rich.text import Text
from textual.widgets import Static

from src.ui.events import EventBus, SwarmAgentUpdate
from src.ui.glyphs import SHADE_DARK, SHADE_LIGHT, g
from src.ui.pixel.engine import SpriteLibrary
from src.ui.theme import get_theme


class SwarmPanel(Static):
    """Displays specialist Swarm worker progress cleanly inside 28 cols."""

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
        self.ascii_mode = color_mode == "ascii"
        self.reduced_motion = reduced_motion
        self.agents: Dict[str, SwarmAgentUpdate] = {}
        self.compact_summary: bool = False
        self._frame_tick: int = 0
        self._dirty: bool = True
        self._unsubs = []
        self.display = False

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

        if not self.agents:
            self.display = False
            self.update("")
            return
        self.display = True

        active = sum(1 for a in self.agents.values() if a.status == "running")
        hdr = Table.grid(expand=True)
        hdr.add_column(ratio=1, no_wrap=True)
        hdr.add_column(justify="right", width=6, no_wrap=True)
        hdr.add_row(Text("SWARM", style=t.muted), Text(f"{active}/{len(self.agents)}", style=t.text))

        if self.compact_summary:
            self.update(hdr)
            return

        rows = [hdr]
        on_ch = g(SHADE_DARK, self.ascii_mode)
        off_ch = g(SHADE_LIGHT, self.ascii_mode)
        line = Text(no_wrap=True)
        for name, ev in list(self.agents.items())[:2]:
            short = ev.role[:4] if ev.role else name[:4]
            pct = max(0.0, min(1.0, float(ev.progress)))
            filled = int(round(pct * 3))
            bar = (on_ch * filled) + (off_ch * (3 - filled))
            col = t.success if ev.status == "done" else (t.danger if ev.status == "error" else t.primary)
            line.append(f"{short} ", style=t.text_secondary)
            line.append(f"{bar} ", style=col)
        rows.append(line)
        self.update(Group(*rows))
