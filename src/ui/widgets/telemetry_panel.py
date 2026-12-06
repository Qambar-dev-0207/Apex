"""
TelemetryPanel for APEX Armory HUD v2.1:
- Always visible in right rail (no placeholder strings)
- Strict grid alignment across EVERY row (LABEL(4) | meter(10) | value(7, right-aligned)):
    CPU ████▌░░░░░   42%
    RAM ████████░░   81%
    TOK            0 t/s
    USD          $0.0042
- Eighth-block sub-cell meter resolution on visible dim track
- Color thresholds: <70 cyan, 70-89 warn, >=90 danger (+ "throttling" when Hardware Bridge acts)
- Eases values over 250ms (`out_cubic`).
"""

from __future__ import annotations

import time
from typing import Optional

from rich.console import Group
from rich.table import Table
from rich.text import Text
from textual.widgets import Static

from src.ui.events import BudgetGateTriggered, EventBus, TelemetryTick
from src.ui.glyphs import EIGHTH_BLOCKS, SHADE_LIGHT, g
from src.ui.theme import blend_hex, get_theme


def _out_cubic(u: float) -> float:
    x = max(0.0, min(1.0, u))
    return 1.0 - (1.0 - x) ** 3


def _eighth_meter(pct: float, width: int = 10, *, fg: str, track: str, ascii_only: bool = False) -> Text:
    clamped = max(0.0, min(100.0, pct))
    exact = (clamped / 100.0) * width
    full = int(exact)
    rem = exact - full
    eighth_idx = int(round(rem * 8))
    if eighth_idx == 8:
        full += 1
        eighth_idx = 0

    out = Text(no_wrap=True)
    if ascii_only:
        out.append("#" * full, style=fg)
        if full < width:
            out.append("-" * (width - full), style=track)
        return out

    if full > 0:
        out.append(EIGHTH_BLOCKS[8] * min(full, width), style=fg)
    rem_cells = width - min(full, width)
    if eighth_idx > 0 and rem_cells > 0:
        out.append(EIGHTH_BLOCKS[eighth_idx], style=fg)
        rem_cells -= 1
    if rem_cells > 0:
        out.append(g(SHADE_LIGHT, False) * rem_cells, style=track)
    return out


class TelemetryPanel(Static):
    """Live system hardware, throughput, and spend telemetry panel with strict column alignment."""

    can_focus = True

    def __init__(
        self,
        bus: EventBus,
        *,
        theme_name: str = "armory",
        ascii_mode: bool = False,
        reduced_motion: bool = False,
    ) -> None:
        super().__init__(id="telemetry-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.ascii_mode = ascii_mode
        self.reduced_motion = reduced_motion

        self._target_cpu: float = 0.0
        self._target_ram: float = 0.0
        self._target_tps: float = 0.0
        self._target_usd: float = 0.0

        self._disp_cpu: float = 0.0
        self._disp_ram: float = 0.0
        self._disp_tps: float = 0.0
        self._disp_usd: float = 0.0

        self._from_cpu: float = 0.0
        self._from_ram: float = 0.0
        self._from_tps: float = 0.0
        self._from_usd: float = 0.0
        self._ease_start: float = 0.0

        self.throttled: bool = False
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

    def set_reduced_motion(self, reduced: bool) -> None:
        self.reduced_motion = reduced
        if reduced:
            self._disp_cpu = self._target_cpu
            self._disp_ram = self._target_ram
            self._disp_tps = self._target_tps
            self._disp_usd = self._target_usd
        self._dirty = True
        self.refresh_view(force=True)

    def _on_tick(self, ev: TelemetryTick) -> None:
        self._from_cpu = self._disp_cpu
        self._from_ram = self._disp_ram
        self._from_tps = self._disp_tps
        self._from_usd = self._disp_usd

        self._target_cpu = max(0.0, min(100.0, float(ev.cpu_percent)))
        self._target_ram = max(0.0, min(100.0, float(ev.ram_percent)))
        self._target_tps = max(0.0, float(ev.tokens_per_sec))
        self._target_usd = max(0.0, float(ev.session_usd))
        self.throttled = bool(ev.throttled)

        if self.reduced_motion:
            self._disp_cpu = self._target_cpu
            self._disp_ram = self._target_ram
            self._disp_tps = self._target_tps
            self._disp_usd = self._target_usd
        else:
            self._ease_start = time.monotonic()

        self._dirty = True
        self.refresh_view()

    def _on_budget(self, ev: BudgetGateTriggered) -> None:
        self._target_usd = max(0.0, float(ev.daily_spend))
        if self.reduced_motion:
            self._disp_usd = self._target_usd
        self._dirty = True
        self.refresh_view()

    def tick_ease(self, now_ts: Optional[float] = None) -> None:
        if self.reduced_motion or self._ease_start <= 0.0:
            return
        ts = time.monotonic() if now_ts is None else now_ts
        u = (ts - self._ease_start) / 0.25
        k = _out_cubic(u)
        self._disp_cpu = self._from_cpu + (self._target_cpu - self._from_cpu) * k
        self._disp_ram = self._from_ram + (self._target_ram - self._from_ram) * k
        self._disp_tps = self._from_tps + (self._target_tps - self._from_tps) * k
        self._disp_usd = self._from_usd + (self._target_usd - self._from_usd) * k
        if u >= 1.0:
            self._ease_start = 0.0
        self._dirty = True
        self.refresh_view()

    def _threshold_color(self, pct: float, theme) -> str:
        if pct >= 90.0:
            return theme.danger
        if pct >= 70.0:
            return theme.warn
        return theme.primary

    def rendered_rows_text(self) -> list[str]:
        """Helper returning formatted 4-row grid strings (`LABEL(4) | meter(10) | value(7)`)."""
        return [
            f"CPU {'#' * 10}{int(round(self._disp_cpu)):>6}%",
            f"RAM {'#' * 10}{int(round(self._disp_ram)):>6}%",
            f"TOK {' ' * 10}{int(round(self._disp_tps)):>3} t/s",
            f"USD {' ' * 10}${self._disp_usd:>6.4f}",
        ]

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)
        track = t.muted_dim

        hdr = Text(no_wrap=True)
        hdr.append("TELEMETRY", style=t.muted)
        if self.throttled:
            hdr.append(" throttling", style=f"bold {t.danger}")

        tbl = Table.grid(expand=False, padding=(0, 0))
        tbl.add_column(width=4, no_wrap=True)
        tbl.add_column(width=10, no_wrap=True)
        tbl.add_column(justify="right", width=8, no_wrap=True)

        cpu_c = self._threshold_color(self._disp_cpu, t)
        ram_c = self._threshold_color(self._disp_ram, t)

        tbl.add_row(
            Text("CPU ", style=t.muted),
            _eighth_meter(self._disp_cpu, 10, fg=cpu_c, track=track, ascii_only=self.ascii_mode),
            Text(f"{int(round(self._disp_cpu)):>7}%", style=cpu_c if self._disp_cpu >= 70 else t.text),
        )
        tbl.add_row(
            Text("RAM ", style=t.muted),
            _eighth_meter(self._disp_ram, 10, fg=ram_c, track=track, ascii_only=self.ascii_mode),
            Text(f"{int(round(self._disp_ram)):>7}%", style=ram_c if self._disp_ram >= 70 else t.text),
        )
        tbl.add_row(
            Text("TOK ", style=t.muted),
            Text(" " * 10),
            Text(f"{int(round(self._disp_tps)):>4} t/s", style=t.text_secondary),
        )
        tbl.add_row(
            Text("USD ", style=t.muted),
            Text(" " * 10),
            Text(f"${self._disp_usd:>7.4f}", style=t.text_secondary),
        )

        self.update(Group(hdr, tbl))
