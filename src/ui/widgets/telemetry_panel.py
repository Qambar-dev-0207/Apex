"""
TelemetryPanel: live CPU / RAM / thermal / GPU meters, sparkline tok/s, and USD spend bar.
"""

from __future__ import annotations

from collections import deque
from typing import Deque, Optional

from rich.console import Group
from rich.table import Table
from rich.text import Text
from textual.widgets import Static

from src.ui.events import BudgetGateTriggered, EventBus, TelemetryTick
from src.ui.theme import get_theme

_SPARK_CHARS = "▁▂▃▄▅▆▇█"


def _bar(pct: float, width: int = 12, ascii_only: bool = False) -> str:
    clamped = max(0.0, min(100.0, pct))
    filled = int(round((clamped / 100.0) * width))
    fill_ch = "#" if ascii_only else "█"
    empty_ch = "-" if ascii_only else "░"
    return (fill_ch * filled) + (empty_ch * (width - filled))


def _sparkline(values: Deque[float], ascii_only: bool = False) -> str:
    if not values:
        return "-" * 8
    mx = max(max(values), 1.0)
    if ascii_only:
        chars = "._-:=+*#"
        return "".join(chars[min(len(chars) - 1, int((v / mx) * (len(chars) - 1)))] for v in values)
    return "".join(_SPARK_CHARS[min(7, int((v / mx) * 7))] for v in values)


class TelemetryPanel(Static):
    """Live system hardware, throughput, and budget telemetry panel."""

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
        self.tps_history: Deque[float] = deque(maxlen=14)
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
        self.tps_history.append(max(0.0, float(ev.tokens_per_sec)))
        self._dirty = True
        self.refresh_view()

    def _on_budget(self, ev: BudgetGateTriggered) -> None:
        self.budget_warning = ev.reason or f"Gate active (${ev.daily_spend:.2f}/${ev.budget_limit:.2f})"
        self._dirty = True
        self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        if self.latest is None:
            head = Text("TELEMETRY // ", style=t.muted)
            head.append("STANDBY\n", style=f"bold {t.primary}")
            head.append("awaiting TelemetryTick...", style=t.muted)
            self.update(head)
            return

        ev = self.latest
        hdr = Text("TELEMETRY // ", style=t.muted)
        hdr.append("LIVE" if not ev.simulated else "SIM", style=f"bold {t.accent if ev.simulated else t.success}")
        if ev.throttled:
            hdr.append(" [THROTTLED]", style=f"bold {t.danger}")

        tbl = Table.grid(expand=True)
        tbl.add_column(width=5)
        tbl.add_column(ratio=1)
        tbl.add_column(justify="right", width=7)

        cpu_c = t.danger if ev.cpu_percent >= 85 else (t.accent if ev.cpu_percent >= 65 else t.primary)
        ram_c = t.danger if ev.ram_percent >= 85 else (t.accent if ev.ram_percent >= 70 else t.primary)
        tbl.add_row(Text("CPU", style=t.muted), Text(_bar(ev.cpu_percent, 12, self.ascii_mode), style=cpu_c), Text(f"{ev.cpu_percent:4.0f}%", style=t.text))
        tbl.add_row(Text("RAM", style=t.muted), Text(_bar(ev.ram_percent, 12, self.ascii_mode), style=ram_c), Text(f"{ev.ram_percent:4.0f}%", style=t.text))

        therm_str = f"{ev.thermal_c:.0f}C" if ev.thermal_c is not None else "n/a"
        gpu_str = f"{ev.gpu_percent:.0f}%" if ev.gpu_percent is not None else "n/a"

        extra = Text()
        extra.append(f"TEMP {therm_str}  GPU {gpu_str}\n", style=t.muted)
        extra.append("TOK/S ", style=t.muted)
        extra.append(_sparkline(self.tps_history, self.ascii_mode), style=t.primary)
        extra.append(f" {ev.tokens_per_sec:4.1f}\n", style=t.text)

        ratio = min(100.0, (ev.session_usd / max(0.01, ev.budget_usd)) * 100.0)
        usd_c = t.danger if ratio >= 85 else (t.accent if ratio >= 60 else t.success)
        extra.append("USD  ", style=t.muted)
        extra.append(_bar(ratio, 10, self.ascii_mode), style=usd_c)
        extra.append(f" ${ev.session_usd:.3f}", style=usd_c)

        items = [hdr, tbl, extra]
        if self.budget_warning:
            items.append(Text(f"! {self.budget_warning[:32]}", style=f"bold {t.accent}"))
        self.update(Group(*items))
