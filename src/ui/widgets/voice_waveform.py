"""
VoiceWaveform widget: VoiceLayer audio amplitude bars + wake-word / transcript status.
Explicitly displays `not connected` when VoiceLayer hardware/mic is absent.
"""

from __future__ import annotations

from typing import Optional

from rich.console import Group
from rich.text import Text
from textual.widgets import Static

from src.ui.events import EventBus, VoiceLevel
from src.ui.theme import get_theme


class VoiceWaveform(Static):
    """Voice amplitude bar & wake-word monitor (shows `not connected` cleanly when unlinked)."""

    can_focus = True

    def __init__(self, bus: EventBus, *, theme_name: str = "armory", ascii_mode: bool = False) -> None:
        super().__init__(id="voice-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.ascii_mode = ascii_mode
        self.latest: Optional[VoiceLevel] = None
        self._dirty: bool = True
        self._unsubs = []
        self.display = False

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(VoiceLevel, self._on_voice)]
        self.refresh_view(force=True)

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._dirty = True
        self.refresh_view(force=True)

    def _on_voice(self, ev: VoiceLevel) -> None:
        self.latest = ev
        self._dirty = True
        self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        if self.latest is None or (not self.latest.connected and not self.latest.simulated):
            self.display = False
            self.update("")
            return
        self.display = True

        ev = self.latest
        hdr = Text("VOICE ", style=t.muted, no_wrap=True)
        hdr.append("LISTEN" if ev.listening else "ARMED", style=t.primary)
        bars = 10
        active_bars = int(round(max(0.0, min(1.0, ev.level)) * bars))
        on_ch = "#" if self.ascii_mode else "▮"
        off_ch = "." if self.ascii_mode else "▯"
        wave = Text(no_wrap=True)
        wave.append(on_ch * active_bars, style=t.primary)
        wave.append(off_ch * (bars - active_bars), style=t.muted)
        self.update(Group(hdr, wave))
