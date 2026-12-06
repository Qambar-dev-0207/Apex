"""
LayerGrid (`src/ui/widgets/layer_grid.py`) — Signature 6x4 Mission Control element.

Features:
- 24 cells grouped by Tier 1-4 (`APEX_LAYERS`)
- Activity brightness decays exponentially (`tau = 1.5s`) using `time.monotonic()`
- Color encodes REAL layer health (`checking`, `online`, `degraded`, `offline`)
- Driven exclusively by real EventBus events (`layer_id` or `resolve_layer_id`),
  plus one gentle ambient active-layer heartbeat every 2s when idle.
- Honest header count (e.g. `LAYERS 22/24 · 2 DEG`), never hardcoded 100%.
"""

from __future__ import annotations

import math
import random
import time
from typing import Dict, Optional

from rich.console import Group
from rich.text import Text
from textual.widgets import Static

from src.ui.events import ApexEvent, BootStepEvent, EventBus, LayerHealthEvent
from src.ui.glyphs import DOT_DIM, DOT_FILLED, DOT_HOLLOW, g
from src.ui.layers import APEX_LAYERS, LAYER_BY_ID, resolve_layer_id
from src.ui.theme import blend_hex, get_theme


class LayerGrid(Static):
    """6x4 Cognitive & Execution Layer telemetry matrix."""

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
        self.active_layer_label: str = "L1 · Reflex & Intent"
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

    def set_layer_health(self, layer_id: str, status: str) -> None:
        lid = layer_id.upper()
        if lid not in LAYER_BY_ID:
            return
        self.health[lid] = status.lower()
        self.last_active_ts[lid] = time.monotonic()
        spec = LAYER_BY_ID[lid]
        self.active_layer_label = f"{lid} {spec.name[:16]}"
        self._dirty = True
        self.refresh_view()

    def _on_any_event(self, ev: ApexEvent) -> None:
        now = time.monotonic()
        if isinstance(ev, BootStepEvent):
            lid = resolve_layer_id(ev.layer_id, ev.layer, ev.detail) or "L19"
            st = ev.status.lower()
            mapped = "offline" if st == "failed" else st
            self.health[lid] = mapped
            self.last_active_ts[lid] = now
            self.active_layer_label = f"{lid} {LAYER_BY_ID[lid].name[:16]}"
            self._dirty = True
            self.refresh_view()
            return

        if isinstance(ev, LayerHealthEvent):
            lid = resolve_layer_id(ev.layer_id, ev.source)
            if lid:
                self.health[lid] = ev.status.lower()
                self.last_active_ts[lid] = now
                self.active_layer_label = f"{lid} {LAYER_BY_ID[lid].name[:16]}"
                self._dirty = True
                self.refresh_view()
            return

        tool = getattr(ev, "tool", "")
        src_comp = getattr(ev, "source_component", "")
        lid = resolve_layer_id(ev.layer_id, ev.source or src_comp, tool)
        if lid is not None:
            self.last_active_ts[lid] = now
            if ev.event_type == "ErrorEvent":
                self.health[lid] = "degraded" if getattr(ev, "recoverable", True) else "offline"
            elif ev.event_type == "RecoveredEvent":
                self.health[lid] = "online"
            self.active_layer_label = f"{lid} {LAYER_BY_ID[lid].name[:16]}"
            self._dirty = True
            self.refresh_view()

    def tick_decay(self, now_ts: Optional[float] = None) -> None:
        if self.reduced_motion:
            return
        ts = time.monotonic() if now_ts is None else now_ts

        # Gentle 2.0s heartbeat on one random online layer
        if (ts - self._last_heartbeat_ts) >= 2.0:
            self._last_heartbeat_ts = ts
            online = [lid for lid, st in self.health.items() if st == "online"]
            if online:
                pick = self._rng.choice(online)
                self.last_active_ts[pick] = ts
                self._dirty = True

        # Throttle decay redraws to 4 Hz (0.25s) to keep idle CPU low
        if (ts - self._last_decay_draw_ts) >= 0.25 and any(
            st == "checking" or (ts - self.last_active_ts.get(lid, 0.0)) < 4.2
            for lid, st in self.health.items()
        ):
            self._last_decay_draw_ts = ts
            self._dirty = True

        if self._dirty:
            self.refresh_view()

    def health_summary(self) -> tuple[int, int, list[str], list[str]]:
        online = sum(1 for st in self.health.values() if st == "online")
        degraded = [LAYER_BY_ID[lid].code for lid, st in self.health.items() if st == "degraded"]
        offline = [LAYER_BY_ID[lid].code for lid, st in self.health.items() if st == "offline"]
        return online, len(APEX_LAYERS), degraded, offline

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)
        now = time.monotonic()

        online, total, degraded, offline = self.health_summary()
        hdr = Text(no_wrap=True)
        hdr.append(f"LAYERS {online}/{total}", style=f"bold {t.text}")
        if offline:
            hdr.append(f" {len(offline)} ERR", style=f"bold {t.danger}")
        elif degraded:
            hdr.append(f" {len(degraded)} DEG", style=f"bold {t.accent}")

        rows = [hdr]
        on_glyph = g(DOT_FILLED, self.ascii_mode)
        dim_glyph = g(DOT_DIM, self.ascii_mode)
        chk_glyph = g(DOT_HOLLOW, self.ascii_mode)

        for tier_idx in range(4):
            tier_layers = APEX_LAYERS[tier_idx * 6 : (tier_idx + 1) * 6]
            line = Text(no_wrap=True)
            line.append(f"T{tier_idx + 1} ", style=t.muted)
            for layer in tier_layers:
                st = self.health.get(layer.layer_id, "online")
                dt = max(0.0, now - self.last_active_ts.get(layer.layer_id, now - 10.0))
                intensity = (0.95 if dt < 5.0 else 0.0) if self.reduced_motion else math.exp(-dt / 1.5)  # tau = 1.5s

                if st == "offline":
                    line.append(f"{on_glyph}  ", style=f"bold {t.danger}")
                elif st == "degraded":
                    line.append(f"{on_glyph}  ", style=f"bold {t.accent}")
                elif st == "checking":
                    pulse_on = int(now * 6) % 2 == 0
                    line.append(f"{chk_glyph}  ", style=t.accent if pulse_on else t.muted)
                elif intensity > 0.42:
                    col = t.primary if intensity > 0.7 else blend_hex(t.primary, t.panel, 0.55)
                    line.append(f"{on_glyph}  ", style=col)
                else:
                    line.append(f"{dim_glyph}  ", style=t.muted)
            rows.append(line)

        rows.append(Text(self.active_layer_label[:20], style=t.muted, no_wrap=True))
        self.update(Group(*rows))
