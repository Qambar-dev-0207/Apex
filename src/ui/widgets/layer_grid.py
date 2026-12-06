"""
LayerGrid (`src/ui/widgets/layer_grid.py`) for APEX Armory HUD v2.1:
- 4x6 matrix of 2-col wide cells ("██") with 1-col gap and tier labels in L3
- States:
  - quiet: subtle barely-visible tint (present, never invisible)
  - recent: cyan decaying smoothly (tau = 1.5s)
  - active: bright cyan + 2-step glow
  - degraded: warn amber
  - down/offline: danger red + "▒▒"
- Single line beneath displays last-active layer name and fades away cleanly after 3.0s
- Unified header: L3 left "LAYERS", L1 right-aligned "24/24"
"""

from __future__ import annotations

import math
import random
import time
from typing import Dict, Optional

from rich.console import Group
from rich.table import Table
from rich.text import Text
from textual.widgets import Static

from src.ui.events import ApexEvent, BootStepEvent, EventBus, LayerHealthEvent
from src.ui.glyphs import FULL_BLOCK, SHADE_LIGHT, SHADE_MED, g
from src.ui.layers import APEX_LAYERS, LAYER_BY_ID, resolve_layer_id
from src.ui.theme import blend_hex, get_theme


class LayerGrid(Static):
    """4x6 Cognitive & Execution Layer matrix."""

    can_focus = True

    def __init__(
        self,
        bus: EventBus,
        *,
        theme_name: str = "armory",
        ascii_mode: bool = False,
        reduced_motion: bool = False,
    ) -> None:
        super().__init__(id="layer-grid-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.ascii_mode = ascii_mode
        self.reduced_motion = reduced_motion

        now = time.monotonic()
        self.health: Dict[str, str] = {layer.layer_id: "online" for layer in APEX_LAYERS}
        self.last_active_ts: Dict[str, float] = {layer.layer_id: now - 10.0 for layer in APEX_LAYERS}
        self.active_layer_label: str = ""
        self._label_until: float = 0.0
        self._last_heartbeat_ts: float = now
        self._last_decay_draw_ts: float = now
        self._rng = random.Random(42)
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe_all(self._on_any_event)]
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

    def _mark_active(self, lid: str, now: float) -> None:
        self.last_active_ts[lid] = now
        spec = LAYER_BY_ID[lid]
        self.active_layer_label = f"{lid} {spec.name}"
        self._label_until = now + 3.0

    def _on_any_event(self, ev: ApexEvent) -> None:
        now = time.monotonic()
        if isinstance(ev, BootStepEvent):
            lid = resolve_layer_id(ev.layer_id, ev.layer, ev.detail) or "L19"
            st = ev.status.lower()
            self.health[lid] = "offline" if st == "failed" else st
            self._mark_active(lid, now)
            self._dirty = True
            self.refresh_view()
            return

        if isinstance(ev, LayerHealthEvent):
            lid = resolve_layer_id(ev.layer_id, ev.source)
            if lid:
                self.health[lid] = ev.status.lower()
                self._mark_active(lid, now)
                self._dirty = True
                self.refresh_view()
            return

        tool = getattr(ev, "tool", "")
        src_comp = getattr(ev, "source_component", "")
        lid = resolve_layer_id(ev.layer_id, ev.source or src_comp, tool)
        if lid is not None:
            self._mark_active(lid, now)
            if ev.event_type == "ErrorEvent":
                self.health[lid] = "degraded" if getattr(ev, "recoverable", True) else "offline"
            elif ev.event_type == "RecoveredEvent":
                self.health[lid] = "online"
            self._dirty = True
            self.refresh_view()

    def tick_decay(self, now_ts: Optional[float] = None) -> None:
        if self.reduced_motion:
            return
        ts = time.monotonic() if now_ts is None else now_ts

        if (ts - self._last_heartbeat_ts) >= 2.0:
            self._last_heartbeat_ts = ts
            online = [lid for lid, st in self.health.items() if st == "online"]
            if online:
                pick = self._rng.choice(online)
                self.last_active_ts[pick] = ts
                self._dirty = True

        if self._label_until > 0 and ts >= self._label_until:
            self._label_until = 0.0
            self.active_layer_label = ""
            self._dirty = True

        if (ts - self._last_decay_draw_ts) >= 0.25 and any(
            st == "checking" or (ts - self.last_active_ts.get(lid, 0.0)) < 4.2
            for lid, st in self.health.items()
        ):
            self._last_decay_draw_ts = ts
            self._dirty = True

        if self._dirty:
            self.refresh_view()

    def health_summary(self) -> tuple[int, int, list[str], list[str]]:
        degraded = [LAYER_BY_ID[lid].code for lid, st in self.health.items() if st == "degraded"]
        offline = [LAYER_BY_ID[lid].code for lid, st in self.health.items() if st == "offline"]
        online = max(0, len(APEX_LAYERS) - len(degraded) - len(offline))
        return online, len(APEX_LAYERS), degraded, offline

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)
        now = time.monotonic()

        online, total, degraded, offline = self.health_summary()
        hdr_tbl = Table.grid(expand=True)
        hdr_tbl.add_column(ratio=1, no_wrap=True)
        hdr_tbl.add_column(justify="right", width=7, no_wrap=True)
        val_col = t.danger if offline else (t.warn if degraded else t.text)
        hdr_tbl.add_row(Text("LAYERS", style=t.muted), Text(f"{online}/{total}", style=val_col))

        full_cell = g(FULL_BLOCK, self.ascii_mode) * 2
        dim_cell = g(SHADE_LIGHT, self.ascii_mode) * 2
        down_cell = g(SHADE_MED, self.ascii_mode) * 2
        dim_tint = t.muted_dim
        mid_tint = blend_hex(t.primary, t.panel, 0.50)

        rows = [hdr_tbl]
        for tier_idx in range(4):
            tier_layers = APEX_LAYERS[tier_idx * 6 : (tier_idx + 1) * 6]
            line = Text(no_wrap=True)
            line.append(f"T{tier_idx + 1} ", style=t.muted)
            for idx, layer in enumerate(tier_layers):
                st = self.health.get(layer.layer_id, "online")
                dt = max(0.0, now - self.last_active_ts.get(layer.layer_id, now - 10.0))
                intensity = (0.90 if dt < 5.0 else 0.0) if self.reduced_motion else math.exp(-dt / 1.5)
                gap = " " if idx < 5 else ""

                if st == "offline":
                    line.append(f"{down_cell}{gap}", style=f"bold {t.danger}")
                elif st == "degraded":
                    line.append(f"{full_cell}{gap}", style=f"bold {t.warn}")
                elif st == "checking":
                    pulse = int(now * 6) % 2 == 0
                    line.append(f"{full_cell}{gap}", style=t.warn if pulse else dim_tint)
                elif intensity > 0.72:
                    line.append(f"{full_cell}{gap}", style=f"bold {t.primary}")
                elif intensity > 0.35:
                    line.append(f"{full_cell}{gap}", style=mid_tint)
                else:
                    line.append(f"{dim_cell}{gap}", style=dim_tint)
            rows.append(line)

        if self.active_layer_label and (self.reduced_motion or now < self._label_until):
            rows.append(Text(self.active_layer_label[:22], style=t.muted, no_wrap=True))
        else:
            rows.append(Text("", no_wrap=True))

        self.update(Group(*rows))
