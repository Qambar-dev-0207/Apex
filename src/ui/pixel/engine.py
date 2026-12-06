"""
Data-driven half-block pixel engine for the APEX Armory HUD.

Renders palette-indexed sprite grids from `src/ui/pixel/sprites/` using
half-block (`▀`/`▄`) terminal cells (each cell = 2 vertical pixels), with:
- Truecolor -> 256 -> 16 -> --ascii graceful color degradation
- Transparency preservation & per-state tint swapping
- Idle 1px vertical breathing bob
- Randomized 3–7s eye blink overlay
- 3-frame dissolve tween when transitioning between mascot states
"""

from __future__ import annotations

import json
import random
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

from rich.color import Color as RColor
from rich.style import Style
from rich.text import Text

from src.ui.theme import (
    PIXEL_RGB_PALETTE,
    STATE_TINTS,
    RgbTuple,
    detect_color_mode,
    get_theme,
    hex_to_rgb,
    rgb_to_ansi_256,
)

SPRITES_DIR = Path(__file__).resolve().parent / "sprites"

# Ordered deterministic pseudo-random pixel reveal mask indices (0..7) for dissolve tweens
_DISSOLVE_THRESHOLDS = (
    (0, 4, 2, 6, 1, 5, 3, 7),
    (5, 1, 7, 3, 4, 0, 6, 2),
    (2, 6, 0, 4, 3, 7, 1, 5),
    (7, 3, 5, 1, 6, 2, 4, 0),
)


@dataclass
class SpriteFrame:
    duration_ms: int
    grid: List[str]


@dataclass
class SpriteAnimation:
    name: str
    width: int
    height: int
    frames: List[SpriteFrame] = field(default_factory=list)
    ascii_fallback: str = ""


def _resolve_color(
    rgb: Optional[RgbTuple],
    color_mode: str,
) -> Optional[RColor]:
    if rgb is None or color_mode == "ascii":
        return None
    r, g, b = rgb
    if color_mode == "truecolor":
        return RColor.from_rgb(r, g, b)
    if color_mode == "256":
        return RColor.from_ansi(rgb_to_ansi_256(r, g, b))
    # 16-color fallback quantized to standard ANSI brightness buckets
    bright = (r + g + b) > 380
    base = (4 if b > 140 else 0) | (2 if g > 140 else 0) | (1 if r > 140 else 0)
    idx = base + (8 if bright and base > 0 else 0)
    if r > 200 and g > 200 and b > 200:
        idx = 15
    elif r < 50 and g < 50 and b < 50:
        idx = 0
    return RColor.from_ansi(idx)


def _tinted_palette(
    state: Optional[str],
    theme_name: str = "armory",
    palette: Optional[Dict[str, Optional[RgbTuple]]] = None,
) -> Dict[str, Optional[RgbTuple]]:
    pal = dict(palette or PIXEL_RGB_PALETTE)
    if not state:
        return pal
    tint = STATE_TINTS.get(state.lower())
    if not tint:
        return pal
    theme = get_theme(theme_name)
    pulse = tint.get("pulse", "")
    if "->" in pulse:
        src_key, _dst = pulse.split("->", 1)
        accent_token = tint.get("accent_token", "primary")
        accent_hex = getattr(theme, accent_token, theme.primary)
        pal[src_key] = hex_to_rgb(accent_hex)
    return pal


def render_grid(
    grid: Sequence[str],
    *,
    color_mode: Optional[str] = None,
    state: Optional[str] = None,
    theme_name: str = "armory",
    ascii_fallback: str = "",
) -> Text:
    """
    Render an arbitrary pixel character grid into crisp half-block Rich Text.
    Wait: 16x16 renders cleanly in 16 cols x 8 rows!
    """
    mode = color_mode or detect_color_mode()
    if mode == "ascii":
        fallback = ascii_fallback or "\n".join(
            "".join("#" if ch != " " else " " for ch in row) for row in grid[::2]
        )
        return Text(fallback.rstrip("\n"))

    pal = _tinted_palette(state, theme_name=theme_name)
    num_rows = (len(grid) + 1) // 2
    num_cols = max((len(r) for r in grid), default=0)

    out = Text()
    for r in range(num_rows):
        top_line = grid[r * 2] if (r * 2) < len(grid) else ""
        bot_line = grid[r * 2 + 1] if (r * 2 + 1) < len(grid) else ""
        for c in range(num_cols):
            ch1 = top_line[c] if c < len(top_line) else " "
            ch2 = bot_line[c] if c < len(bot_line) else " "
            rgb1 = pal.get(ch1)
            rgb2 = pal.get(ch2)

            c1 = _resolve_color(rgb1, mode)
            c2 = _resolve_color(rgb2, mode)

            if c1 is None and c2 is None:
                out.append(" ")
            elif c1 is None:
                out.append("\u2584", style=Style(color=c2))
            elif c2 is None:
                out.append("\u2580", style=Style(color=c1))
            else:
                out.append("\u2580", style=Style(color=c1, bgcolor=c2))
        if r < num_rows - 1:
            out.append("\n")
    return out


def shift_grid_vertical(grid: Sequence[str], dy: int) -> List[str]:
    """Shift a pixel grid by `dy` pixels (1px bob) keeping fixed dimensions."""
    if dy == 0 or not grid:
        return list(grid)
    width = max(len(r) for r in grid)
    blank = " " * width
    rows = [(r + blank)[:width] for r in grid]
    if dy > 0:
        return [blank] * min(dy, len(rows)) + rows[: max(0, len(rows) - dy)]
    shift = min(-dy, len(rows))
    return rows[shift:] + [blank] * shift


def apply_blink(grid: Sequence[str]) -> List[str]:
    """Close mascot eyes on screen rows (rows 5-6) for randomized blink frames."""
    out: List[str] = []
    for idx, row in enumerate(grid):
        if idx in (5, 6):
            # Replace bright iris pixels inside the visor screen (cols 3..9) with '#'
            chars = list(row)
            for col in range(min(3, len(chars)), min(10, len(chars))):
                if chars[col] in ("O", "W", "C", "M", "G", "R", "U"):
                    chars[col] = "#"
            out.append("".join(chars))
        else:
            out.append(row)
    return out


def dissolve_grids(prev_grid: Sequence[str], next_grid: Sequence[str], step: int, total_steps: int = 3) -> List[str]:
    """
    Deterministic 2-4 frame dissolve tween between `prev_grid` and `next_grid`.
    """
    if total_steps <= 1 or step >= total_steps:
        return list(next_grid)
    rows = max(len(prev_grid), len(next_grid))
    cols = max(
        max((len(r) for r in prev_grid), default=0),
        max((len(r) for r in next_grid), default=0),
    )
    threshold = int(((step + 1) / (total_steps + 1)) * 8)
    blended: List[str] = []
    for r in range(rows):
        p_row = (prev_grid[r] if r < len(prev_grid) else "").ljust(cols)
        n_row = (next_grid[r] if r < len(next_grid) else "").ljust(cols)
        t_row = _DISSOLVE_THRESHOLDS[r % len(_DISSOLVE_THRESHOLDS)]
        chars = [
            n_row[c] if t_row[c % len(t_row)] < threshold else p_row[c]
            for c in range(cols)
        ]
        blended.append("".join(chars))
    return blended


class SpriteLibrary:
    """Loads sprite JSON packs from `src/ui/pixel/sprites/` on demand with caching."""

    def __init__(self, base_dir: Optional[Path] = None) -> None:
        self.base_dir = base_dir or SPRITES_DIR
        self._mascot_cache: Dict[str, SpriteAnimation] = {}
        self._logo_cache: Optional[SpriteAnimation] = None
        self._icons_cache: Optional[Dict[str, Tuple[List[str], str]]] = None
        self._swarm_cache: Optional[Dict[str, SpriteAnimation]] = None

    def available_mascot_states(self) -> List[str]:
        mascot_dir = self.base_dir / "mascot"
        if not mascot_dir.exists():
            return []
        return sorted(p.stem for p in mascot_dir.glob("*.json"))

    def get_mascot(self, state: str) -> SpriteAnimation:
        key = state.lower().strip() or "focus"
        if key in self._mascot_cache:
            return self._mascot_cache[key]
        path = self.base_dir / "mascot" / f"{key}.json"
        if not path.exists():
            path = self.base_dir / "mascot" / "focus.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        frames = [
            SpriteFrame(duration_ms=int(f.get("duration_ms", 350)), grid=list(f.get("grid", [])))
            for f in data.get("frames", [])
        ]
        if not frames:
            frames = [SpriteFrame(duration_ms=400, grid=[])]
        anim = SpriteAnimation(
            name=data.get("name", key),
            width=int(data.get("width", 16)),
            height=int(data.get("height", 16)),
            frames=frames,
            ascii_fallback=str(data.get("ascii_fallback", "")),
        )
        self._mascot_cache[key] = anim
        return anim

    def get_logo(self) -> SpriteAnimation:
        if self._logo_cache is not None:
            return self._logo_cache
        path = self.base_dir / "logo" / "apex_wordmark.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        frames = [
            SpriteFrame(duration_ms=int(f.get("duration_ms", 600)), grid=list(f.get("grid", [])))
            for f in data.get("frames", [])
        ]
        self._logo_cache = SpriteAnimation(
            name=data.get("name", "apex_wordmark"),
            width=int(data.get("width", 24)),
            height=int(data.get("height", 8)),
            frames=frames,
            ascii_fallback=str(data.get("ascii", "APEX")),
        )
        return self._logo_cache

    def get_icon(self, name: str) -> Tuple[List[str], str]:
        if self._icons_cache is None:
            path = self.base_dir / "icons" / "hud_icons.json"
            data = json.loads(path.read_text(encoding="utf-8"))
            self._icons_cache = {
                k: (list(v.get("grid", [])), str(v.get("ascii", f"[{k[:1].upper()}]")))
                for k, v in data.get("icons", {}).items()
            }
        return self._icons_cache.get(name.lower(), ([], f"[{name[:1].upper()}]"))

    def get_swarm_avatar(self, role: str) -> SpriteAnimation:
        if self._swarm_cache is None:
            path = self.base_dir / "swarm" / "avatars.json"
            data = json.loads(path.read_text(encoding="utf-8"))
            parsed: Dict[str, SpriteAnimation] = {}
            for k, v in data.get("avatars", {}).items():
                frames = [
                    SpriteFrame(duration_ms=int(f.get("duration_ms", 420)), grid=list(f.get("grid", [])))
                    for f in v.get("frames", [])
                ]
                parsed[k] = SpriteAnimation(
                    name=k,
                    width=8,
                    height=8,
                    frames=frames,
                    ascii_fallback=str(v.get("ascii", f"[{k[:3].upper()}]")),
                )
            self._swarm_cache = parsed
        key = role.lower().strip()
        if key in ("architect", "critic", "web", "code"):
            key = {"architect": "researcher", "critic": "researcher", "web": "researcher", "code": "coder"}[key]
        return self._swarm_cache.get(key) or self._swarm_cache["researcher"]


class MascotAnimator:
    """
    Stateful mascot animation controller tracking:
    - multi-frame loop with per-frame durations
    - 1px vertical breathing bob
    - randomized blink every 3–7s
    - 3-frame dissolve tween across state transitions
    """

    def __init__(
        self,
        library: Optional[SpriteLibrary] = None,
        *,
        reduced_motion: bool = False,
        rng: Optional[random.Random] = None,
    ) -> None:
        self.library = library or SpriteLibrary()
        self.reduced_motion = reduced_motion
        self._rng = rng or random.Random()
        self.state: str = "focus"
        self.frame_index: int = 0
        self._elapsed_ms: float = 0.0
        self._breath_ms: float = 0.0
        self._blink_countdown_ms: float = self._next_blink_interval_ms()
        self._blinking_ms: float = 0.0
        self._prev_grid: Optional[List[str]] = None
        self._tween_step: int = 0
        self._tween_elapsed_ms: float = 0.0
        self._tween_total_steps: int = 3

    def _next_blink_interval_ms(self) -> float:
        return self._rng.uniform(3000.0, 7000.0)

    def current_raw_grid(self, frame_idx: Optional[int] = None) -> List[str]:
        anim = self.library.get_mascot(self.state)
        idx = self.frame_index if frame_idx is None else frame_idx
        return list(anim.frames[idx % len(anim.frames)].grid)

    def set_state(self, new_state: str) -> bool:
        target = new_state.lower().strip() or "focus"
        if target == self.state:
            return False
        if not self.reduced_motion:
            self._prev_grid = self.current_raw_grid()
            self._tween_step = 0
            self._tween_elapsed_ms = 0.0
        self.state = target
        self.frame_index = 0
        self._elapsed_ms = 0.0
        return True

    def advance(self, dt_ms: float) -> bool:
        """
        Advance animation clocks by `dt_ms`.
        Returns True if the visible mascot frame changed and needs repaint.
        """
        if self.reduced_motion or dt_ms <= 0:
            return False

        dirty = False
        anim = self.library.get_mascot(self.state)
        cur_frame = anim.frames[self.frame_index % len(anim.frames)]

        # Dissolve tween progress (~55ms per tween frame)
        if self._prev_grid is not None:
            self._tween_elapsed_ms += dt_ms
            new_step = int(self._tween_elapsed_ms // 55.0)
            if new_step != self._tween_step:
                self._tween_step = new_step
                dirty = True
            if self._tween_step >= self._tween_total_steps:
                self._prev_grid = None
                dirty = True

        # Multi-frame sprite cycle
        self._elapsed_ms += dt_ms
        if len(anim.frames) > 1 and self._elapsed_ms >= max(60, cur_frame.duration_ms):
            self._elapsed_ms = 0.0
            self.frame_index = (self.frame_index + 1) % len(anim.frames)
            dirty = True

        # 1px idle breathing bob (~1400ms cycle)
        old_bob = int((self._breath_ms // 1400.0) % 2)
        self._breath_ms += dt_ms
        new_bob = int((self._breath_ms // 1400.0) % 2)
        if new_bob != old_bob:
            dirty = True

        # Blink every 3-7 seconds for ~140ms
        if self._blinking_ms > 0:
            self._blinking_ms -= dt_ms
            if self._blinking_ms <= 0:
                self._blinking_ms = 0.0
                self._blink_countdown_ms = self._next_blink_interval_ms()
                dirty = True
        else:
            self._blink_countdown_ms -= dt_ms
            if self._blink_countdown_ms <= 0:
                self._blinking_ms = 140.0
                dirty = True

        return dirty

    def render(
        self,
        *,
        color_mode: Optional[str] = None,
        theme_name: str = "armory",
        frame_zero_exact: bool = False,
    ) -> Text:
        """Render the current composite frame (sprite + tween + bob + blink)."""
        anim = self.library.get_mascot(self.state)
        if frame_zero_exact or self.reduced_motion:
            grid = list(anim.frames[0].grid)
        else:
            grid = self.current_raw_grid()
            if self._prev_grid is not None:
                grid = dissolve_grids(self._prev_grid, grid, self._tween_step, self._tween_total_steps)
            else:
                bob = int((self._breath_ms // 1400.0) % 2)
                if bob == 1 and self.state != "sleeping":
                    grid = shift_grid_vertical(grid, 1)
                if self._blinking_ms > 0 and self.state != "sleeping":
                    grid = apply_blink(grid)

        return render_grid(
            grid,
            color_mode=color_mode,
            state=self.state,
            theme_name=theme_name,
            ascii_fallback=anim.ascii_fallback,
        )
