"""
TelemetryPanel for APEX Armory HUD v2:
- 8-level CPU/RAM sparklines (`▁▂▃▄▅▆▇█`) with right-aligned percentages
- Thresholds: >=80% amber, >=90% red + `!` + visible `THROTTLING` badge when Hardware Bridge throttles
- Strict single-source glyphs from `src/ui/glyphs.py` and tight 28-col safe formatting.
"""

from __future__ import annotations

from collections import deque
from typing import Deque, Optional

from rich.console import Group
from rich.table import Table
from rich.text import Text
from textual.widgets import Static

from src.ui.events import BudgetGateTriggered, EventBus, TelemetryTick
from src.ui.glyphs import SPARK_LEVELS, WARN_BANG, g
from src.ui.theme import get_theme


def _sparkline(values: Deque[float], ascii_only: bool = False) -> str:
    if not values:
        return "-" * 8 if ascii_only else g(SPARK_LEVELS[0], False) * 8
    mx = max(max(values), 100.0)
    if ascii_only:
        chars = "._-:=+*#"
        return "".join(chars[min(7, int((v / mx) * 7))] for v in values)
    return "".join(SPARK_LEVELS[min(7, max(0, int((v / mx) * 7)))] for v in values)


class TelemetryPanel(Static):
    """Live CPU/RAM/throttling/cost telemetry panel."""

    can_focus = True

    def __init__(
        self,
        bus: EventBus,
        *,
        theme_name: str = "armory",
        ascii_mode: bool = False,
    ) -> None:
        super().__init__(id="telemetry-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.ascii_mode = ascii_mode
        self.latest: Optional[TelemetryTick] = None
        self.cpu_history: Deque[float] = deque([0.0] * 8, maxlen=8)
        self.ram_history: Deque[float] = deque([0.0] * 8, maxlen=8)
        self.budget_warning: str = ""
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [
            self.bus.subscribe(TelemetryTick, self._on_tick),
            self.bus.subscribe(BudgetGateTriggered, self._on_budget),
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

    def _on_tick(self, ev: TelemetryTick) -> None:
        self.latest = ev
        self.cpu_history.append(max(0.0, min(100.0, float(ev.cpu_percent))))
        self.ram_history.append(max(0.0, min(100.0, float(ev.ram_percent))))
        self._dirty = True
        self.refresh_view()

    def _on_budget(self, ev: BudgetGateTriggered) -> None:
        self.budget_warning = ev.reason or f"${ev.daily_spend:.2f}/${ev.budget_limit:.2f}"
        self._dirty = True
        self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        hdr = Text(no_wrap=True)
        hdr.append("TELEMETRY", style=f"bold {t.text}")
        if self.latest is None:
            self.update(Group(hdr, Text("standby...", style=t.muted)))
            return

        ev = self.latest
        if ev.simulated:
            hdr.append(" [sim]", style=t.accent)
        if ev.throttled or ev.cpu_percent >= 90.0 or ev.ram_percent >= 90.0:
            hdr.append(" THROTTLING", style=f"bold {t.danger}")

        tbl = Table.grid(expand=True)
        tbl.add_column(width=4, no_wrap=True)
        tbl.add_column(ratio=1, no_wrap=True)
        tbl.add_column(justify="right", width=7, no_wrap=True)

        cpu_c = t.danger if ev.cpu_percent >= 90 else (t.accent if ev.cpu_percent >= 80 else t.primary)
        ram_c = t.danger if ev.ram_percent >= 90 else (t.accent if ev.ram_percent >= 80 else t.primary)
        cpu_bang = f" {g(WARN_BANG, self.ascii_mode)}" if ev.cpu_percent >= 90 else ""
        ram_bang = f" {g(WARN_BANG, self.ascii_mode)}" if ev.ram_percent >= 90 else ""

        tbl.add_row(
            Text("CPU", style=t.muted),
            Text(_sparkline(self.cpu_history, self.ascii_mode), style=cpu_c),
            Text(f"{ev.cpu_percent:3.0f}%{cpu_bang}", style=f"bold {cpu_c}" if cpu_bang else t.text),
        )
        tbl.add_row(
            Text("RAM", style=t.muted),
            Text(_sparkline(self.ram_history, self.ascii_mode), style=ram_c),
            Text(f"{ev.ram_percent:3.0f}%{ram_bang}", style=f"bold {ram_c}" if ram_bang else t.text),
        )

        footer = Text(no_wrap=True)
        footer.append("USD ", style=t.muted)
        footer.append(f"${ev.session_usd:.4f}", style=t.text_secondary)
        footer.append(f"  {ev.tokens_per_sec:4.0f}t/s", style=t.muted)

        rows = [hdr, tbl, footer]
        if self.budget_warning:
            rows.append(Text(f"{g(WARN_BANG, self.ascii_mode)} {self.budget_warning[:24]}", style=t.accent, no_wrap=True))
        self.update(Group(*rows))
