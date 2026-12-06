"""
TopBar (`HeaderBar`) for APEX Armory HUD v2:
- Canonical 1x gradient wordmark (23x4 half-block, cyan -> magenta)
- Workspace badge
- Interactive Provider Router Strip with 1-cell brand dots, half-block pills, sliding active border
- Right-aligned odometer session spend & wall-clock time
"""

from __future__ import annotations

import datetime
import os
import time
from dataclasses import dataclass
from typing import Dict, List, Optional

from rich.table import Table
from rich.text import Text
from textual.widgets import Static

from src.ui.events import AgentStateChanged, BudgetGateTriggered, EventBus, RouterSwitchEvent, TelemetryTick
from src.ui.glyphs import ARROW_RIGHT, DIAMOND_FILLED, DOT_BULLET, DOT_FILLED, PILL_LEFT, PILL_RIGHT, g
from src.ui.pixel.engine import SpriteLibrary, render_wordmark
from src.ui.theme import PROVIDER_DOT_COLORS, blend_hex, get_theme


@dataclass
class _ProviderSlot:
    key: str
    label: str
    health: str = "online"  # online | degraded | offline
    latency_ms: Optional[float] = None
    active: bool = False


class HeaderBar(Static):
    """Top docked Mission Control bar."""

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
            "gemini": _ProviderSlot("gemini", "Gemini 3.1 Pro", health="online", latency_ms=None, active=True),
            "groq": _ProviderSlot("groq", "Groq", health="online", latency_ms=None, active=False),
            "mimo": _ProviderSlot("mimo", "MiMo v2.5-pro", health="online", latency_ms=None, active=False),
        }
        self.mode: str = "DEFAULT"
        self.session_usd: float = 0.0
        self._display_usd: float = 0.0
        self._odometer_start: float = 0.0
        self._odometer_from: float = 0.0
        self._budget_usd: float = 5.0
        self.simulated: bool = False
        self._layout_width: int = 150
        self._last_clock_min: str = ""
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [
            self.bus.subscribe(TelemetryTick, self._on_telemetry),
            self.bus.subscribe(BudgetGateTriggered, self._on_budget),
            self.bus.subscribe(RouterSwitchEvent, self._on_router_switch),
            self.bus.subscribe(AgentStateChanged, self._on_state),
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
        if ev.mode and ev.mode != self.mode:
            self.mode = ev.mode
            changed = True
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
        if ev.simulated != self.simulated:
            self.simulated = ev.simulated
            changed = True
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
            s.active = (k == key) if ev.active else s.active
        if ev.model:
            slot.label = ev.model
        if ev.health:
            slot.health = ev.health
        if ev.latency_ms is not None:
            slot.latency_ms = ev.latency_ms
        self._dirty = True
        self.refresh_view()

    def _on_budget(self, ev: BudgetGateTriggered) -> None:
        self.session_usd = ev.daily_spend
        if self.reduced_motion:
            self._display_usd = self.session_usd
        self._budget_usd = ev.budget_limit
        self._dirty = True
        self.refresh_view()

    def _on_state(self, _ev: AgentStateChanged) -> None:
        pass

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

    def _render_provider_pill(self, slot: _ProviderSlot, theme) -> Text:
        p_cap_l = g(PILL_LEFT, self.ascii_mode)
        p_cap_r = g(PILL_RIGHT, self.ascii_mode)
        dot_glyph = g(DOT_FILLED, self.ascii_mode)

        bg_tint = blend_hex(theme.primary, theme.panel_alt, 0.22) if slot.active else theme.panel_alt
        dot_color = PROVIDER_DOT_COLORS.get(slot.key, theme.primary)
        if slot.health == "offline":
            dot_color = theme.danger
        elif slot.health == "degraded":
            dot_color = theme.accent

        pill = Text()
        pill.append(p_cap_l, style=bg_tint)
        name_style = f"bold {theme.text} on {bg_tint}" if slot.active else f"{theme.text_secondary} on {bg_tint}"
        label = slot.label if self._layout_width >= 135 else slot.label.split()[0]
        pill.append(f"{label} ", style=name_style)
        pill.append(dot_glyph, style=f"{dot_color} on {bg_tint}")
        if slot.latency_ms is not None and self._layout_width >= 115:
            pill.append(f" {int(round(slot.latency_ms))}ms", style=f"{theme.muted} on {bg_tint}")
        pill.append(p_cap_r, style=bg_tint)
        pill.append(" ")
        return pill

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)
        w = self._layout_width

        tbl = Table.grid(expand=True)
        tbl.add_column(width=24 if w >= 92 else 14, no_wrap=True)
        tbl.add_column(ratio=1, no_wrap=True)
        tbl.add_column(justify="right", width=18, no_wrap=True)

        if w >= 92:
            left = render_wordmark(
                scale=1,
                theme_name=self.theme_name,
                color_mode=self.color_mode,
                surface="panel",
                glow=(not self.reduced_motion and self.color_mode == "truecolor"),
            )
        else:
            left = Text(f"APEX {g(ARROW_RIGHT, self.ascii_mode)} OMEGA", style=f"bold {t.primary}")

        # Center metadata row + router strip
        mid = Text(no_wrap=True, overflow="ellipsis")
        ws_title = "O M E G A" if w >= 140 else "OMEGA"
        mid.append(f" {g(ARROW_RIGHT, self.ascii_mode)} {ws_title}   ", style=f"bold {t.primary}")
        mid.append(f"{g(DIAMOND_FILLED, self.ascii_mode)} {self.workspace[:22]}", style=t.text_secondary)
        if self.simulated:
            mid.append("  [sim]", style=f"bold {t.accent}")
        mid.append("\n ")
        slots = list(self.providers.values()) if w >= 120 else list(self.providers.values())[:2]
        for slot in slots:
            mid.append_text(self._render_provider_pill(slot, t))

        # Right odometer spend & clock
        clock_str = self._last_clock_min or datetime.datetime.now().strftime("%H:%M")
        spend_ratio = self.session_usd / max(0.01, self._budget_usd)
        spend_col = t.danger if spend_ratio >= 0.90 else (t.accent if spend_ratio >= 0.75 else t.text)
        right = Text(justify="right", no_wrap=True)
        right.append(f"${self._display_usd:.4f}  ", style=f"bold {spend_col}")
        right.append(clock_str, style=f"bold {t.text_secondary}")
        right.append("\n")
        right.append(f"{self.mode.upper()} {g(DOT_BULLET, self.ascii_mode)} F1", style=t.muted)

        tbl.add_row(left, mid, right)
        self.update(tbl)
