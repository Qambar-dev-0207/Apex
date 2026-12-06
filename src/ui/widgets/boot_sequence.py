"""
BootSequence v2 (`src/ui/widgets/boot_sequence.py`):
Monotonic time-based choreography (<=3.0s full once per 12h, else 0.8s quick boot):
  0.00-0.30s : bg tint ramp + dim dust (ULTRA only)
  0.30-1.30s : SWARM ASSEMBLE (~150 single-pixel particles converge out_cubic onto x2 wordmark)
  1.30-1.70s : 400ms bright sweep across x2 wordmark + "THINK · BUILD · EVOLVE" typing (25ms/char)
  1.70-2.60s : mascot scanline wipe (60ms/row), eyes open last + real 24-cell layer probe snake
  2.60-3.00s : ready transition; any key skips immediately.
Also provides pure deterministic `render_at(t_sec, ...)` for SVG filmstrip & snapshots.
"""

from __future__ import annotations

import json
import math
import random
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from rich.align import Align
from rich.console import Group
from rich.text import Text
from textual.binding import Binding
from textual.containers import Vertical
from textual.events import Key
from textual.screen import ModalScreen
from textual.widgets import Static

from src.ui.events import BootStepEvent, EventBus
from src.ui.glyphs import DOT_BULLET, DOT_DIM, DOT_FILLED, DOT_HOLLOW, g
from src.ui.layers import APEX_LAYERS, resolve_layer_id
from src.ui.pixel.engine import (
    MascotAnimator,
    SpriteLibrary,
    load_wordmark_bitmap,
    render_rgb_pixels,
    render_wordmark,
)
from src.ui.theme import (
    RgbTuple,
    get_theme,
    hex_to_rgb,
    interpolate_rgb,
)

BOOT_STATE_PATH = Path(".apex") / "boot_state.json"


def _out_cubic(u: float) -> float:
    x = max(0.0, min(1.0, u))
    return 1.0 - (1.0 - x) ** 3


def _out_back(u: float, overshoot: float = 1.15) -> float:
    x = max(0.0, min(1.0, u))
    c3 = overshoot + 1.0
    return 1.0 + c3 * ((x - 1.0) ** 3) + overshoot * ((x - 1.0) ** 2)


@dataclass
class _SwarmParticle:
    sx: float
    sy: float
    tx: int
    ty: int
    delay: float
    color: RgbTuple


def should_run_full_boot(now_epoch: Optional[float] = None, state_path: Path = BOOT_STATE_PATH) -> bool:
    """True at most once per 12h (43200s); returns True if never run cleanly."""
    ts = time.time() if now_epoch is None else now_epoch
    try:
        if state_path.exists():
            data = json.loads(state_path.read_text(encoding="utf-8"))
            last = float(data.get("last_full_boot_ts", 0.0))
            if (ts - last) < 43200.0:
                return False
    except Exception:
        pass
    return True


def record_full_boot(now_epoch: Optional[float] = None, state_path: Path = BOOT_STATE_PATH) -> None:
    ts = time.time() if now_epoch is None else now_epoch
    try:
        state_path.parent.mkdir(parents=True, exist_ok=True)
        state_path.write_text(json.dumps({"last_full_boot_ts": ts}), encoding="utf-8")
    except Exception:
        pass


class BootSequence(ModalScreen[None]):
    """Full-screen monotonic boot splash with SWARM ASSEMBLE and real health probe."""

    BINDINGS = [
        Binding("escape", "skip_boot", "Skip", priority=True),
        Binding("enter", "skip_boot", "Skip", priority=True),
        Binding("space", "skip_boot", "Skip", priority=True),
    ]

    def __init__(
        self,
        bus: EventBus,
        *,
        sprite_library: Optional[SpriteLibrary] = None,
        theme_name: str = "armory",
        color_mode: str = "truecolor",
        reduced_motion: bool = False,
        allow_dust: bool = False,
        force_full: bool = False,
        fixed_time_sec: Optional[float] = None,
        auto_dismiss: bool = True,
    ) -> None:
        super().__init__()
        self.bus = bus
        self.sprites = sprite_library or SpriteLibrary()
        self.theme_name = theme_name
        self.color_mode = color_mode
        self.ascii_mode = color_mode == "ascii"
        self.reduced_motion = reduced_motion
        self.allow_dust = allow_dust
        self.force_full = force_full
        self.fixed_time_sec = fixed_time_sec
        self.auto_dismiss = auto_dismiss

        full = force_full or should_run_full_boot()
        self.duration_sec: float = 2.95 if (full and not reduced_motion) else 0.80
        self._start_ts: float = time.monotonic()
        self.layer_health: Dict[str, str] = {}
        self._particles: List[_SwarmParticle] = []
        self._dust: List[Tuple[int, int]] = []
        self._bmp_w: int = 46
        self._bmp_h: int = 14
        self._mascot = MascotAnimator(library=self.sprites, reduced_motion=True)
        self._mascot.set_state("connected", hard_cut=True)
        self._timer = None
        self._unsubs = []
        self._init_particles()

    def _init_particles(self) -> None:
        bmp = load_wordmark_bitmap(scale=2, base_dir=self.sprites.base_dir)
        self._bmp_h = len(bmp)
        self._bmp_w = max((len(r) for r in bmp), default=46)
        coords = [(c, r) for r, row in enumerate(bmp) for c, ch in enumerate(row) if ch == "#"]
        rng = random.Random(2026)
        rng.shuffle(coords)
        selected = coords[:150] if len(coords) > 150 else coords

        t = get_theme(self.theme_name)
        palette = (hex_to_rgb(t.primary), hex_to_rgb(t.accent), hex_to_rgb(t.secondary))
        self._particles = []
        for idx, (tx, ty) in enumerate(selected):
            edge = idx % 4
            if edge == 0:
                sx, sy = rng.uniform(0, self._bmp_w), -2.0
            elif edge == 1:
                sx, sy = self._bmp_w + 3.0, rng.uniform(0, self._bmp_h)
            elif edge == 2:
                sx, sy = rng.uniform(0, self._bmp_w), self._bmp_h + 2.0
            else:
                sx, sy = -3.0, rng.uniform(0, self._bmp_h)
            self._particles.append(
                _SwarmParticle(
                    sx=sx,
                    sy=sy,
                    tx=tx,
                    ty=ty,
                    delay=rng.uniform(0.0, 0.40),
                    color=palette[idx % 3],
                )
            )
        self._dust = [(rng.randint(0, 45), rng.randint(0, 6)) for _ in range(18)]

    def compose(self):
        with Vertical(id="help-card"):
            yield Static("", id="boot-body")

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(BootStepEvent, self._on_boot_step)]
        self.refresh_view()
        if self.fixed_time_sec is None:
            self._timer = self.set_interval(1.0 / 24.0, self._tick)

    def on_unmount(self) -> None:
        if self._timer is not None:
            self._timer.stop()
            self._timer = None
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def on_key(self, _event: Key) -> None:
        if self.fixed_time_sec is None:
            self.action_skip_boot()

    def _on_boot_step(self, ev: BootStepEvent) -> None:
        lid = resolve_layer_id(ev.layer_id, ev.layer, ev.detail)
        if lid:
            st = ev.status.lower()
            self.layer_health[lid] = "offline" if st == "failed" else st
        elif ev.layer:
            self.layer_health[ev.layer] = ev.status.lower()
        self.refresh_view()

    def _tick(self) -> None:
        now = time.monotonic()
        elapsed = now - self._start_ts
        self.refresh_view(t_sec=elapsed)
        if self.auto_dismiss and elapsed >= self.duration_sec:
            if self.duration_sec > 2.0:
                record_full_boot()
            self.action_skip_boot()

    def action_skip_boot(self) -> None:
        if self._timer is not None:
            self._timer.stop()
            self._timer = None
        try:
            self.dismiss(None)
        except Exception:
            pass

    def render_at(self, t_sec: float) -> Group:
        """Render exact choreography state for monotonic time `t_sec` (used by SVG & filmstrip)."""
        t = get_theme(self.theme_name)
        dot = g(DOT_BULLET, self.ascii_mode)

        # Quick boot or reduced motion maps straight to crisp settled frame
        if self.duration_sec < 1.5 or self.reduced_motion:
            word = render_wordmark(scale=2, theme_name=self.theme_name, color_mode=self.color_mode, surface="panel_alt")
            tag = Text(f"THINK {dot} BUILD {dot} EVOLVE", style=f"bold {t.text_secondary}", justify="center")
            mascot = self._mascot.render(color_mode=self.color_mode, theme_name=self.theme_name)
            return Group(Align.center(word), tag, Text(""), Align.center(mascot), self._render_layer_probe(t_sec, t))

        # 0.00-0.30: ramp bg + optional ULTRA dust
        if t_sec < 0.30:
            grid: List[List[Optional[RgbTuple]]] = [[None] * self._bmp_w for _ in range(self._bmp_h)]
            if self.allow_dust and self.color_mode == "truecolor":
                dim_rgb = hex_to_rgb(t.muted)
                for dx, dy in self._dust:
                    if dy * 2 < self._bmp_h and dx < self._bmp_w:
                        grid[dy * 2][dx] = dim_rgb
            word = render_rgb_pixels(grid, color_mode=self.color_mode, ascii_fallback=" ")
            return Group(Align.center(word), Text("INITIALIZING SWARM...", style=t.muted, justify="center"))

        # 0.30-1.30: SWARM ASSEMBLE (~150 particles converge onto x2 wordmark pixels)
        if t_sec < 1.30:
            grid = [[None] * self._bmp_w for _ in range(self._bmp_h)]
            c_start = hex_to_rgb(t.primary)
            c_end = hex_to_rgb(t.secondary)
            white = hex_to_rgb(t.text)
            for pt in self._particles:
                local_t = max(0.0, (t_sec - 0.30 - pt.delay) / 0.60)
                if local_t <= 0.0:
                    continue
                if local_t >= 1.0:
                    px, py = pt.tx, pt.ty
                    col = white if (1.0 <= local_t < 1.08) else interpolate_rgb(c_start, c_end, px / max(1, self._bmp_w - 1))
                else:
                    eased = _out_back(local_t, overshoot=0.9) if local_t > 0.7 else _out_cubic(local_t)
                    px = int(round(pt.sx + (pt.tx - pt.sx) * eased))
                    py = int(round(pt.sy + (pt.ty - pt.sy) * eased))
                    col = pt.color
                if 0 <= py < self._bmp_h and 0 <= px < self._bmp_w:
                    grid[py][px] = col
            word = render_rgb_pixels(grid, color_mode=self.color_mode, ascii_fallback="APEX")
            return Group(Align.center(word), Text("ASSEMBLING CORE...", style=t.primary, justify="center"))

        # 1.30-1.70: wordmark sweep + tagline typing at 25ms/char
        sweep = ((t_sec - 1.30) / 0.40) if t_sec < 1.70 else None
        flash = 1.30 <= t_sec < 1.36
        word = render_wordmark(
            scale=2,
            theme_name=self.theme_name,
            color_mode=self.color_mode,
            surface="panel_alt",
            sweep_pos=sweep,
            glow=False,
            flash=flash,
        )
        full_tag = f"THINK {dot} BUILD {dot} EVOLVE"
        typed_len = min(len(full_tag), max(0, int((t_sec - 1.30) / 0.025)))
        tag = Text(full_tag[:typed_len], style=f"bold {t.text_secondary}", justify="center")

        # 1.70-2.60: mascot scanline wipe (60ms/row)
        items = [Align.center(word), tag, Text("")]
        if t_sec >= 1.70:
            rows_shown = min(16, max(1, int((t_sec - 1.70) / 0.055)))
            mascot = self._mascot.render(
                color_mode=self.color_mode,
                theme_name=self.theme_name,
                scanline_rows=rows_shown,
            )
            items.append(Align.center(mascot))

        items.append(self._render_layer_probe(t_sec, t))
        items.append(Text("Press any key to enter HUD", style=t.muted, justify="center"))
        return Group(*items)

    def _render_layer_probe(self, t_sec: float, t) -> Text:
        snake_count = min(len(APEX_LAYERS), max(0, int((t_sec - 1.20) * 18)))
        on_g = g(DOT_FILLED, self.ascii_mode)
        chk_g = g(DOT_HOLLOW, self.ascii_mode)
        dim_g = g(DOT_DIM, self.ascii_mode)

        line = Text("\n", justify="center")
        online = 0
        degraded = []
        offline = []
        for idx, spec in enumerate(APEX_LAYERS):
            real_st = self.layer_health.get(spec.layer_id)
            if real_st == "offline":
                offline.append(spec.code)
                line.append(on_g + " ", style=f"bold {t.danger}")
            elif real_st == "degraded":
                degraded.append(spec.code)
                line.append(on_g + " ", style=f"bold {t.accent}")
            elif real_st == "online":
                online += 1
                line.append(on_g + " ", style=f"bold {t.success}")
            elif idx < snake_count:
                # Real probe not reported yet -> pulse checking (NEVER fake green!)
                line.append(chk_g + " ", style=t.accent if (int(t_sec * 8 + idx) % 2 == 0) else t.muted)
            else:
                line.append(dim_g + " ", style=t.muted)

        summary = f"\n{online}/{len(APEX_LAYERS)} online"
        if degraded:
            summary += f" | {len(degraded)} degraded ({','.join(degraded[:3])})"
        if offline:
            summary += f" | {len(offline)} offline ({','.join(offline[:3])})"
        line.append(summary, style=t.text_secondary)
        return line

    def refresh_view(self, t_sec: Optional[float] = None) -> None:
        elapsed = self.fixed_time_sec if self.fixed_time_sec is not None else (
            (time.monotonic() - self._start_ts) if t_sec is None else t_sec
        )
        try:
            self.query_one("#boot-body", Static).update(self.render_at(elapsed))
        except Exception:
            pass
