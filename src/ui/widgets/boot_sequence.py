"""
BootSequence: <=3s glitch-reveal logo & skippable staggered real health checklist.
"""

from __future__ import annotations

from typing import Dict, Optional

from rich.align import Align
from rich.console import Group
from rich.text import Text
from textual.binding import Binding
from textual.containers import Vertical
from textual.screen import ModalScreen
from textual.widgets import Static

from src.ui.events import BootStepEvent, EventBus
from src.ui.pixel.engine import SpriteLibrary, render_grid
from src.ui.theme import get_theme


class BootSequence(ModalScreen[None]):
    """Animated Armory HUD boot splash with staggered real health probe checklist."""

    BINDINGS = [
        Binding("escape", "skip_boot", "Skip"),
        Binding("enter", "skip_boot", "Skip"),
        Binding("space", "skip_boot", "Skip"),
        Binding("s", "skip_boot", "Skip"),
    ]

    def __init__(
        self,
        bus: EventBus,
        *,
        sprite_library: Optional[SpriteLibrary] = None,
        theme_name: str = "armory",
        color_mode: str = "truecolor",
        reduced_motion: bool = False,
        max_duration_sec: float = 2.8,
    ) -> None:
        super().__init__()
        self.bus = bus
        self.sprites = sprite_library or SpriteLibrary()
        self.theme_name = theme_name
        self.color_mode = color_mode
        self.reduced_motion = reduced_motion
        self.max_duration_sec = max_duration_sec
        self.steps: Dict[str, BootStepEvent] = {}
        self._frame: int = 0
        self._anim_timer = None
        self._dismiss_timer = None
        self._unsubs = []

    def compose(self):
        with Vertical(id="help-card"):
            yield Static("", id="boot-body")

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(BootStepEvent, self._on_boot_step)]
        self.refresh_view()
        if not self.reduced_motion:
            self._anim_timer = self.set_interval(0.18, self._tick_anim)
        self._dismiss_timer = self.set_timer(self.max_duration_sec, self.action_skip_boot)

    def on_unmount(self) -> None:
        if self._anim_timer is not None:
            self._anim_timer.stop()
        if self._dismiss_timer is not None:
            self._dismiss_timer.stop()
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def _on_boot_step(self, ev: BootStepEvent) -> None:
        if ev.layer:
            self.steps[ev.layer] = ev
            self.refresh_view()
            if len(self.steps) >= 5 and all(s.status != "checking" for s in self.steps.values()):
                if self._dismiss_timer is not None:
                    self._dismiss_timer.stop()
                self._dismiss_timer = self.set_timer(0.45, self.action_skip_boot)

    def _tick_anim(self) -> None:
        self._frame += 1
        self.refresh_view()

    def action_skip_boot(self) -> None:
        try:
            self.dismiss(None)
        except Exception:
            pass

    def refresh_view(self) -> None:
        t = get_theme(self.theme_name)
        logo = self.sprites.get_logo()
        f_idx = 0 if self.reduced_motion else (self._frame % len(logo.frames))
        logo_art = render_grid(
            logo.frames[f_idx].grid,
            color_mode=self.color_mode,
            theme_name=self.theme_name,
            ascii_fallback=logo.ascii_fallback,
        )
        mascot = self.sprites.get_mascot("connected")
        mascot_art = render_grid(
            mascot.frames[0].grid,
            color_mode=self.color_mode,
            state="connected",
            theme_name=self.theme_name,
            ascii_fallback=mascot.ascii_fallback,
        )

        checklist = Text("\n")
        if not self.steps:
            checklist.append("Initializing 24-layer cognitive substrate...\n", style=t.muted)
        else:
            for layer, ev in self.steps.items():
                col = t.success if ev.status == "online" else (t.accent if ev.status in ("checking", "degraded") else t.danger)
                mark = "+" if ev.status == "online" else ("~" if ev.status in ("checking", "degraded") else "x")
                lat = f" ({ev.latency_ms:.0f}ms)" if ev.latency_ms is not None else ""
                checklist.append(f" [{mark}] {layer:<22} {ev.status.upper()}{lat}\n", style=col)

        footer = Text("\nPress Space, Enter, or Esc to skip boot overlay...", style=t.muted)
        self.query_one("#boot-body", Static).update(
            Group(
                Align.center(logo_art),
                Text("SOVEREIGN OMEGA // ARMORY HUD", style=f"bold {t.primary}", justify="center"),
                Align.center(mascot_art),
                checklist,
                footer,
            )
        )
