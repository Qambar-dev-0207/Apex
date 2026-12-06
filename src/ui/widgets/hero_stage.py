"""
HeroStage (`src/ui/widgets/hero_stage.py`) for APEX Armory HUD v2.1:
Centered landing stage inside `#hud-body` when `has_messages == False`:
- Scales by terminal rows: >=42 mascot x2 (32x16) + wordmark x2 (46x7);
  30-41 mascot x1 (16x8) + wordmark x2; <30 wordmark x1 only.
- Wordmark bright-band sweep every 12s; lit pixels only (no shadow halo cells).
- Letter-spaced tagline THINK · BUILD · EVOLVE
- ONE factual line computed from real health checks (never hardcoded/probing...)
- Action chips (/analyze, /web, /genius, /project; adds /compass only if unindexed).
"""

from __future__ import annotations

import time
from typing import Dict, Optional

from rich.align import Align
from rich.console import Group
from rich.text import Text
from textual.widgets import Static

from src.ui.events import (
    BootStepEvent,
    CompassProgress,
    EventBus,
    LayerHealthEvent,
)
from src.ui.glyphs import DOT_BULLET, SHADOW_LINE, g
from src.ui.layers import APEX_LAYERS, LAYER_BY_ID, resolve_layer_id
from src.ui.pixel.engine import MascotAnimator, SpriteLibrary, render_wordmark
from src.ui.theme import blend_hex, get_theme


class HeroStage(Static):
    """Centered Hero launch state inside the unified HUD container."""

    def __init__(
        self,
        bus: EventBus,
        *,
        sprite_library: Optional[SpriteLibrary] = None,
        theme_name: str = "armory",
        color_mode: str = "truecolor",
        reduced_motion: bool = False,
    ) -> None:
        super().__init__(id="hero-stage")
        self.bus = bus
        self.sprites = sprite_library or SpriteLibrary()
        self.theme_name = theme_name
        self.color_mode = color_mode
        self.ascii_mode = color_mode == "ascii"
        self.reduced_motion = reduced_motion

        self.animator = MascotAnimator(library=self.sprites, reduced_motion=reduced_motion)
        self.animator.set_state("focus", hard_cut=True)
        self.layer_health: Dict[str, str] = {}
        self.compass_indexed: bool = False
        self.compass_files: int = 0
        self.last_boot_ms: Optional[float] = None
        self.available_rows: int = 45
        self._start_ts: float = time.monotonic()
        self._transition_t: float = 0.0  # 0.0 = Hero, >0..1.0 = transitioning out
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [
            self.bus.subscribe(BootStepEvent, self._on_boot),
            self.bus.subscribe(LayerHealthEvent, self._on_layer),
            self.bus.subscribe(CompassProgress, self._on_compass),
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
        self.animator.reduced_motion = reduced
        self._dirty = True
        self.refresh_view(force=True)

    def set_available_rows(self, rows: int) -> None:
        if rows != self.available_rows:
            self.available_rows = rows
            self._dirty = True
            self.refresh_view(force=True)

    def set_transition_progress(self, t_norm: float) -> None:
        self._transition_t = max(0.0, min(1.0, t_norm))
        self._dirty = True
        self.refresh_view(force=True)

    def _on_boot(self, ev: BootStepEvent) -> None:
        lid = resolve_layer_id(ev.layer_id, ev.layer, ev.detail)
        if lid:
            st = ev.status.lower()
            self.layer_health[lid] = "offline" if st == "failed" else st
        if ev.latency_ms is not None:
            self.last_boot_ms = ev.latency_ms
        self._dirty = True
        self.refresh_view()

    def _on_layer(self, ev: LayerHealthEvent) -> None:
        lid = resolve_layer_id(ev.layer_id, ev.source)
        if lid:
            self.layer_health[lid] = ev.status.lower()
            self._dirty = True
            self.refresh_view()

    def _on_compass(self, ev: CompassProgress) -> None:
        if ev.status == "ready" and ev.files_indexed > 0:
            self.compass_indexed = True
            self.compass_files = ev.files_indexed
        else:
            self.compass_indexed = False
            self.compass_files = 0
        self._dirty = True
        self.refresh_view()

    def _factual_status_line(self) -> str:
        total = len(APEX_LAYERS)
        if not self.layer_health:
            parts = []
        else:
            degraded = [LAYER_BY_ID[k].code for k, v in self.layer_health.items() if k in LAYER_BY_ID and v == "degraded"]
            offline = [LAYER_BY_ID[k].code for k, v in self.layer_health.items() if k in LAYER_BY_ID and v == "offline"]
            online = max(0, total - len(degraded) - len(offline))
            parts = [f"{online}/{total} layers online"]
            if degraded:
                parts.append(f"{len(degraded)} degraded: {', '.join(degraded[:3])}")
            if offline:
                parts.append(f"{len(offline)} offline: {', '.join(offline[:3])}")
        if self.compass_indexed and self.compass_files > 0:
            parts.append(f"{self.compass_files} files mapped")
        if self.last_boot_ms is not None and not self.compass_indexed:
            parts.append(f"{int(round(self.last_boot_ms))} ms")
        return " · ".join(parts)

    def tick_animation(self, now_ts: Optional[float] = None, dt_ms: float = 40.0) -> None:
        if self.reduced_motion:
            return
        ts = time.monotonic() if now_ts is None else now_ts
        changed = self.animator.advance(dt_ms)
        # 12s period wordmark sweep (0.45s active sweep window)
        cycle = (ts - self._start_ts) % 12.0
        in_sweep = cycle <= 0.45
        if changed or in_sweep:
            self._dirty = True
            self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)
        dot = g(DOT_BULLET, self.ascii_mode)
        now = time.monotonic()
        cycle = (now - self._start_ts) % 12.0
        sweep_pos = (cycle / 0.45) if (not self.reduced_motion and cycle <= 0.45) else None

        rows = self.available_rows
        items = []

        # Scale by available height rows: >=42 mascot x2 + wordmark x2; 30-41 mascot x1 + wordmark x2; <30 wordmark x1
        if rows >= 42:
            mascot = self.animator.render(color_mode=self.color_mode, theme_name=self.theme_name, scale=2)
            shadow = Text(g(SHADOW_LINE, self.ascii_mode) * 20, style=t.muted)
            wordmark = render_wordmark(
                scale=2, theme_name=self.theme_name, color_mode=self.color_mode, glow=False, sweep_pos=sweep_pos
            )
            items.extend([Align.center(mascot), Align.center(shadow), Text(""), Align.center(wordmark)])
        elif rows >= 30:
            mascot = self.animator.render(color_mode=self.color_mode, theme_name=self.theme_name, scale=1)
            shadow = Text(g(SHADOW_LINE, self.ascii_mode) * 10, style=t.muted)
            wordmark = render_wordmark(
                scale=2, theme_name=self.theme_name, color_mode=self.color_mode, glow=False, sweep_pos=sweep_pos
            )
            items.extend([Align.center(mascot), Align.center(shadow), Align.center(wordmark)])
        else:
            wordmark = render_wordmark(
                scale=1, theme_name=self.theme_name, color_mode=self.color_mode, glow=False, sweep_pos=sweep_pos
            )
            items.append(Align.center(wordmark))

        # Letter-spaced tagline + ONE factual health line
        tagline = Text(f"T H I N K  {dot}  B U I L D  {dot}  E V O L V E", style=f"bold {t.text_secondary}")
        items.append(Text(""))
        items.append(Align.center(tagline))

        fact = self._factual_status_line()
        if fact:
            items.append(Align.center(Text(fact, style=t.muted)))

        # Surface-tint action chips (no borders, primary cyan command + muted desc)
        chips = [
            ("/analyze", "code map"),
            ("/web", "research"),
            ("/genius", "deep reasoning"),
            ("/project", "new workspace"),
        ]
        if not self.compass_indexed:
            chips.append(("/compass", "index"))

        chip_line = Text(no_wrap=True)
        bg_chip = blend_hex(t.panel_alt, t.bg, 0.8)
        for cmd, desc in chips[:4] if rows < 36 else chips:
            chip_line.append(f" {cmd}", style=f"bold {t.primary} on {bg_chip}")
            chip_line.append(f" {desc} ", style=f"{t.muted} on {bg_chip}")
            chip_line.append("  ")

        items.append(Text(""))
        items.append(Align.center(chip_line))
        self.update(Group(*items))
