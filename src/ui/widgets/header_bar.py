"""
TopBar (`HeaderBar`) for APEX Armory HUD v2.1:
- Strictly 1 row high on raised surface, zero border
- Left: 1-row letter-spaced gradient 'A P E X' (>=140) or 'APEX' (<140) + workspace
- Center: Provider strip (active = bold bright L1, others muted L3; dot = health only; <120 cols = dots only)
- Right: odometer session cost · clock (`$0.0042 · 20:10`)
"""

from __future__ import annotations

import datetime
import os
import time
from dataclasses import dataclass
from typing import Dict, Optional

from rich.table import Table
from rich.text import Text
from textual.widgets import Static

from src.ui.events import BudgetGateTriggered, EventBus, RouterSwitchEvent, TelemetryTick
from src.ui.glyphs import DOT_BULLET, DOT_FILLED, g
from src.ui.pixel.engine import SpriteLibrary, render_wordmark_inline
from src.ui.theme import get_theme


@dataclass
class _ProviderSlot:
    key: str
    label: str
    health: str = "online"  # online | degraded | offline
    active: bool = False


class HeaderBar(Static):
    """Single-row raised Mission Control header bar."""

    def __init__(
        self,
        bus: EventBus,
        *,
        sprite_library: Optional[SpriteLibrary] = None,
        theme_name: str = "armory",
        color_mode: str = "truecolor",
        reduced_motion: bool = False,
        workspace: Optional[str] = None,
    ) -> None:
        super().__init__(id="header-bar")
        self.bus = bus
        self.sprites = sprite_library or SpriteLibrary()
        self.theme_name = theme_name
        self.color_mode = color_mode
        self.ascii_mode = color_mode == "ascii"
        self.reduced_motion = reduced_motion
        self.workspace = workspace or os.path.basename(os.getcwd())

        self.providers: Dict[str, _ProviderSlot] = {
            "gemini": _ProviderSlot("gemini", "Gemini 3.1 Pro", health="online", active=True),
            "groq": _ProviderSlot("groq", "Groq", health="online", active=False),
            "mimo": _ProviderSlot("mimo", "MiMo", health="online", active=False),
        }
        self.session_usd: float = 0.0
        self._display_usd: float = 0.0
        self._odometer_start: float = 0.0
        self._odometer_from: float = 0.0
        self._budget_usd: float = 5.0
        self._layout_width: int = 150
        self._last_clock_min: str = ""
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [
            self.bus.subscribe(TelemetryTick, self._on_telemetry),
            self.bus.subscribe(BudgetGateTriggered, self._on_budget),
            self.bus.subscribe(RouterSwitchEvent, self._on_router_switch),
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

    def set_width(self, width: int) -> None:
        if width != self._layout_width:
            self._layout_width = width
            self._dirty = True
            self.refresh_view(force=True)

    def _on_telemetry(self, ev: TelemetryTick) -> None:
        changed = False
        if abs(ev.session_usd - self.session_usd) > 1e-6:
            self._odometer_from = self._display_usd
            self.session_usd = ev.session_usd
            if self.reduced_motion:
                self._display_usd = self.session_usd
            else:
                self._odometer_start = time.monotonic()
            changed = True
        if ev.budget_usd > 0:
            self._budget_usd = ev.budget_usd
        if ev.model:
            self._activate_provider_by_model(ev.model)
            changed = True
        if changed:
            self._dirty = True
            self.refresh_view()

    def _activate_provider_by_model(self, model: str) -> None:
        low = model.lower()
        key = "gemini" if "gemini" in low else ("groq" if "groq" in low or "llama" in low else ("mimo" if "mimo" in low else None))
        if key:
            for k, slot in self.providers.items():
                slot.active = (k == key)

    def _on_router_switch(self, ev: RouterSwitchEvent) -> None:
        key = ev.provider.strip().lower() or "gemini"
        slot = self.providers.get(key)
        if slot is None:
            slot = _ProviderSlot(key=key, label=ev.model or ev.provider.title())
            self.providers[key] = slot
        for k, s in self.providers.items():
            if ev.active:
                s.active = (k == key)
        if ev.model:
            slot.label = ev.model
        if ev.health:
            slot.health = ev.health
        self._dirty = True
        self.refresh_view()

    def _on_budget(self, ev: BudgetGateTriggered) -> None:
        self.session_usd = ev.daily_spend
        if self.reduced_motion:
            self._display_usd = self.session_usd
        self._budget_usd = ev.budget_limit
        self._dirty = True
        self.refresh_view()

    def tick_time_and_odometer(self, now_ts: Optional[float] = None) -> None:
        ts = time.monotonic() if now_ts is None else now_ts
        dirty = False
        clock_now = datetime.datetime.now().strftime("%H:%M")
        if clock_now != self._last_clock_min:
            self._last_clock_min = clock_now
            dirty = True

        if abs(self._display_usd - self.session_usd) > 1e-6:
            if self.reduced_motion:
                self._display_usd = self.session_usd
            else:
                elapsed = ts - self._odometer_start
                t_norm = min(1.0, max(0.0, elapsed / 0.25))
                self._display_usd = self._odometer_from + (self.session_usd - self._odometer_from) * t_norm
            dirty = True

        if dirty:
            self._dirty = True
            self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)
        w = self._layout_width
        dot_g = g(DOT_FILLED, self.ascii_mode)
        sep = g(DOT_BULLET, self.ascii_mode)

        tbl = Table.grid(expand=True)
        tbl.add_column(ratio=1, no_wrap=True)
        tbl.add_column(justify="center", ratio=1, no_wrap=True)
        tbl.add_column(justify="right", width=16, no_wrap=True)

        left = Text(no_wrap=True, overflow="ellipsis")
        left.append_text(
            render_wordmark_inline(theme_name=self.theme_name, color_mode=self.color_mode, letter_spaced=(w >= 140))
        )
        left.append(f"  {self.workspace[:24]}", style=t.text_secondary)

        center = Text(no_wrap=True, overflow="ellipsis")
        for idx, slot in enumerate(self.providers.values()):
            if idx > 0:
                center.append("  ", style=t.muted)
            h_col = t.success if slot.health == "online" else (t.warn if slot.health == "degraded" else t.danger)
            if w < 120:
                center.append(dot_g, style=f"bold {h_col}" if slot.active else h_col)
            else:
                lbl_style = f"bold {t.text}" if slot.active else t.muted
                center.append(f"{slot.label} ", style=lbl_style)
                center.append(dot_g, style=h_col)

        clock_str = self._last_clock_min or datetime.datetime.now().strftime("%H:%M")
        ratio = self.session_usd / max(0.01, self._budget_usd)
        spend_col = t.danger if ratio >= 0.90 else (t.warn if ratio >= 0.70 else t.text_secondary)
        right = Text(justify="right", no_wrap=True)
        right.append(f"${self._display_usd:.4f}", style=spend_col)
        right.append(f" {sep} {clock_str}", style=t.muted)

        tbl.add_row(left, center, right)
        self.update(tbl)
