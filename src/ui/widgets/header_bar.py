"""
Top HUD HeaderBar: pixel logo wordmark, active model, cognitive mode, and session spend.
"""

from __future__ import annotations

import os
from typing import Optional

from rich.console import Group
from rich.table import Table
from rich.text import Text
from textual.widgets import Static

from src.ui.events import AgentStateChanged, BudgetGateTriggered, EventBus, TelemetryTick
from src.ui.pixel.engine import SpriteLibrary, render_grid
from src.ui.theme import get_theme


class HeaderBar(Static):
    """Top docked Armory HUD bar."""

    DEFAULT_CSS = """
    HeaderBar {
        height: 4;
        layout: horizontal;
    }
    """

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
        self.reduced_motion = reduced_motion
        self.workspace = workspace or os.path.basename(os.getcwd())

        self.model: str = "MiMo v2.5-pro"
        self.mode: str = "DEFAULT"
        self.session_usd: float = 0.0
        self.budget_usd: float = 5.0
        self.tokens_total: int = 0
        self.agent_state: str = "focus"
        self.budget_gated: bool = False
        self.simulated: bool = False
        self._logo_frame: int = 0
        self._logo_tick_count: int = 0
        self._compact: bool = False
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [
            self.bus.subscribe(TelemetryTick, self._on_telemetry),
            self.bus.subscribe(BudgetGateTriggered, self._on_budget_gate),
            self.bus.subscribe(AgentStateChanged, self._on_state),
        ]
        self.refresh_view(force=True)

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def _on_telemetry(self, ev: TelemetryTick) -> None:
        changed = False
        if ev.model and ev.model != self.model:
            self.model = ev.model
            changed = True
        if ev.mode and ev.mode != self.mode:
            self.mode = ev.mode
            changed = True
        if abs(ev.session_usd - self.session_usd) > 1e-6:
            self.session_usd = ev.session_usd
            changed = True
        if ev.budget_usd > 0 and abs(ev.budget_usd - self.budget_usd) > 1e-6:
            self.budget_usd = ev.budget_usd
            changed = True
        tot = ev.tokens_in + ev.tokens_out
        if tot != self.tokens_total:
            self.tokens_total = tot
            changed = True
        if ev.simulated != self.simulated:
            self.simulated = ev.simulated
            changed = True
        if changed:
            self._dirty = True
            self.refresh_view()

    def _on_budget_gate(self, ev: BudgetGateTriggered) -> None:
        self.session_usd = ev.daily_spend
        self.budget_usd = ev.budget_limit
        self.budget_gated = True
        if ev.economy_forced:
            self.mode = "ECONOMY"
        self._dirty = True
        self.refresh_view()

    def _on_state(self, ev: AgentStateChanged) -> None:
        if ev.state != self.agent_state:
            self.agent_state = ev.state
            self._dirty = True
            self.refresh_view()

    def set_compact(self, compact: bool) -> None:
        if compact != self._compact:
            self._compact = compact
            self._dirty = True
            self.refresh_view()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._dirty = True
        self.refresh_view()

    def tick_logo(self) -> None:
        if self.reduced_motion or self._compact:
            return
        self._logo_tick_count += 1
        if self._logo_tick_count % 2 != 0:
            return
        self._logo_frame = (self._logo_frame + 1) % max(1, len(self.sprites.get_logo().frames))
        self._dirty = True
        self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        tbl = Table.grid(expand=True)
        tbl.add_column(ratio=1, no_wrap=True)
        tbl.add_column(justify="center", ratio=2, no_wrap=True)
        tbl.add_column(justify="right", ratio=1, no_wrap=True)

        if self._compact:
            left = Text(f"APEX [{self.mode}]", style=f"bold {t.primary}")
        else:
            logo = self.sprites.get_logo()
            g = logo.frames[self._logo_frame % len(logo.frames)].grid
            left = render_grid(
                g,
                color_mode=self.color_mode,
                theme_name=self.theme_name,
                ascii_fallback=logo.ascii_fallback,
            )

        mode_style = t.secondary if self.mode.upper() == "GENIUS" else (t.accent if "ECON" in self.mode.upper() else t.primary)
        center = Text()
        center.append("MODEL ", style=t.muted)
        center.append(self.model, style=f"bold {t.text}")
        center.append("  |  MODE ", style=t.muted)
        center.append(self.mode.upper(), style=f"bold {mode_style}")
        center.append("  |  WS ", style=t.muted)
        center.append(self.workspace, style=t.text)
        center.append("\n")
        center.append("STATE ", style=t.muted)
        center.append(self.agent_state.upper(), style=f"bold {t.success if self.agent_state != 'alert' else t.danger}")
        if self.simulated:
            center.append("  [SIM]", style=f"bold {t.accent}")
        center.append(f"  |  F1 Help  F2:{t.name}  Ctrl+P Cmds", style=t.muted)

        spend_ratio = (self.session_usd / max(0.01, self.budget_usd))
        spend_color = t.danger if (self.budget_gated or spend_ratio >= 0.85) else (t.accent if spend_ratio >= 0.5 else t.success)
        right = Text(justify="right")
        right.append("SPEND ", style=t.muted)
        right.append(f"${self.session_usd:.4f}", style=f"bold {spend_color}")
        right.append(f" / ${self.budget_usd:.2f}\n", style=t.muted)
        right.append("TOKENS ", style=t.muted)
        right.append(f"{self.tokens_total:,}", style=t.primary)

        tbl.add_row(left, center, right)
        self.update(tbl)
