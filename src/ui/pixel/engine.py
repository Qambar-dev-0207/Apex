"""
Data-driven half-block pixel engine for APEX Armory HUD v2.

Provides:
- Canonical 5x7 wordmark rendering at x1 (23x4 TopBar) and x2 (46x7 Splash) with
  cyan -> magenta truecolor gradient, 35%/12% faked glow, and swarm particle targets.
- Half-block (`▀`/`▄`) palette-indexed sprite renderer with truecolor -> 256 -> 16 -> ascii.
- Monotonic time-based mascot animator:
  - 3s breathing cycle, 3-7s randomized blink (2x2 amber eyes -> 1px slit)
  - antenna blink, focus-tracking 1px eye shift, 4-LED mouth voice equalizer
  - 3-frame dissolve transitions, scanline reveal, and MINI 8x4 compact presence.
"""

from __future__ import annotations

import json
import math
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
    blend_rgb,
    detect_color_mode,
    get_theme,
    hex_to_rgb,
    interpolate_rgb,
    rgb_to_ansi_256,
)

SPRITES_DIR = Path(__file__).resolve().parent / "sprites"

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


def _resolve_color(rgb: Optional[RgbTuple], color_mode: str) -> Optional[RColor]:
    if rgb is None or color_mode == "ascii":
        return None
    r, g, b = rgb
    if color_mode == "truecolor":
        return RColor.from_rgb(r, g, b)
    if color_mode == "256":
        return RColor.from_ansi(rgb_to_ansi_256(r, g, b))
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
        src_key, _ = pulse.split("->", 1)
        accent_token = tint.get("accent_token", "accent")
        accent_hex = getattr(theme, accent_token, theme.accent)
        pal[src_key] = hex_to_rgb(accent_hex)
    return pal


def render_rgb_pixels(
    pixels: Sequence[Sequence[Optional[RgbTuple]]],
    *,
    color_mode: Optional[str] = None,
    ascii_fallback: str = "",
) -> Text:
    """Render an arbitrary 2D `(R, G, B) | None` grid into half-block Rich Text."""
    mode = color_mode or detect_color_mode()
    if mode == "ascii":
        if ascii_fallback:
            return Text(ascii_fallback)
        return Text("\n".join("".join("#" if px else " " for px in row) for row in pixels[::2]))

    num_rows = (len(pixels) + 1) // 2
    num_cols = max((len(r) for r in pixels), default=0)
    out = Text()
    for r in range(num_rows):
        top = pixels[r * 2] if (r * 2) < len(pixels) else []
        bot = pixels[r * 2 + 1] if (r * 2 + 1) < len(pixels) else []
        for c in range(num_cols):
            p1 = top[c] if c < len(top) else None
            p2 = bot[c] if c < len(bot) else None
            c1 = _resolve_color(p1, mode)
            c2 = _resolve_color(p2, mode)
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


def render_grid(
    grid: Sequence[str],
    *,
    color_mode: Optional[str] = None,
    state: Optional[str] = None,
    theme_name: str = "armory",
    ascii_fallback: str = "",
    eye_glow: bool = False,
) -> Text:
    """Render palette-indexed pixel rows into crisp half-block Rich Text."""
    mode = color_mode or detect_color_mode()
    if mode == "ascii":
        fallback = ascii_fallback or "\n".join(
            "".join("#" if ch != " " else " " for ch in row) for row in grid[::2]
        )
        return Text(fallback.rstrip("\n"))

    pal = _tinted_palette(state, theme_name=theme_name)
    theme = get_theme(theme_name)
    eye_rgb = pal.get("O") or hex_to_rgb(theme.accent)
    panel_rgb = hex_to_rgb(theme.panel)

    h = len(grid)
    w = max((len(r) for r in grid), default=0)
    rgb_rows: List[List[Optional[RgbTuple]]] = [[None] * w for _ in range(h)]

    for r in range(h):
        row = grid[r]
        for c in range(w):
            ch = row[c] if c < len(row) else " "
            rgb_rows[r][c] = pal.get(ch)

    # Faked glow (35% then 12% around mascot eyes onto adjacent '#' visor cells only)
    if eye_glow and mode == "truecolor" and eye_rgb is not None:
        eye_coords = [
            (r, c)
            for r in range(min(9, h))
            for c in range(w)
            if c < len(grid[r]) and grid[r][c] in ("O", "W")
        ]
        for r in range(min(9, h)):
            for c in range(w):
                if c < len(grid[r]) and grid[r][c] == "#" and eye_coords:
                    dist = min(abs(r - er) + abs(c - ec) for er, ec in eye_coords)
                    if dist == 1:
                        rgb_rows[r][c] = blend_rgb(eye_rgb, rgb_rows[r][c] or panel_rgb, 0.35)
                    elif dist == 2:
                        rgb_rows[r][c] = blend_rgb(eye_rgb, rgb_rows[r][c] or panel_rgb, 0.12)

    return render_rgb_pixels(rgb_rows, color_mode=mode, ascii_fallback=ascii_fallback)


def load_wordmark_bitmap(scale: int = 1, base_dir: Optional[Path] = None) -> List[str]:
    """
    Build the canonical 5x7 pixel bitmap for `APEX` (`23x7` at scale=1 -> 23x4 cells,
    `46x14` at scale=2 -> 46x7 cells) from `logo/apex_wordmark.json`.
    """
    path = (base_dir or SPRITES_DIR) / "logo" / "apex_wordmark.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    glyphs = data["glyphs_5x7"]
    letters = ("A", "P", "E", "X")
    rows: List[str] = []
    for r in range(7):
        line = ".".join(glyphs[ch][r] for ch in letters)
        row = "".join("#" if px == "#" else " " for px in line)
        if scale <= 1:
            rows.append(row)
        else:
            scaled = "".join(px * scale for px in row)
            for _ in range(scale):
                rows.append(scaled)
    return rows


def wordmark_target_pixels(scale: int = 2, base_dir: Optional[Path] = None) -> List[Tuple[int, int]]:
    """Return list of `(x, y)` foreground pixels in the wordmark for particle assembly."""
    bmp = load_wordmark_bitmap(scale=scale, base_dir=base_dir)
    return [
        (c, r)
        for r, line in enumerate(bmp)
        for c, ch in enumerate(line)
        if ch == "#"
    ]


def render_wordmark(
    *,
    scale: int = 1,
    theme_name: str = "armory",
    color_mode: Optional[str] = None,
    surface: str = "panel",
    sweep_pos: Optional[float] = None,
    glow: bool = True,
    flash: bool = False,
) -> Text:
    """
    Render the canonical APEX wordmark with left-to-right cyan -> magenta gradient,
    clean half-block silhouette (`▀`/`▄`/`█`), and subtle background halo glow that
    never fills inside letter cutouts.
    """
    mode = color_mode or detect_color_mode()
    if mode == "ascii":
        return Text("APEX" if scale == 1 else "  A   P   E   X  ")

    bmp = load_wordmark_bitmap(scale=scale)
    h = len(bmp)
    w = max((len(r) for r in bmp), default=0)
    t = get_theme(theme_name)
    c1 = hex_to_rgb(t.primary)
    c2 = hex_to_rgb(t.secondary)
    white = hex_to_rgb(t.text)
    bg_rgb = hex_to_rgb(getattr(t, surface, t.panel))

    on_mask = [[(c < len(bmp[r]) and bmp[r][c] == "#") for c in range(w)] for r in range(h)]
    fg_pixels: List[List[Optional[RgbTuple]]] = [[None] * w for _ in range(h)]
    halo_bg: List[List[Optional[RgbTuple]]] = [[None] * w for _ in range(h)]

    for r in range(h):
        for c in range(w):
            grad = interpolate_rgb(c1, c2, c / max(1, w - 1))
            if on_mask[r][c]:
                col = white if flash else grad
                if sweep_pos is not None:
                    band = abs((c / max(1, w - 1)) - sweep_pos)
                    if band < 0.08:
                        col = blend_rgb(white, grad, 1.0 - (band / 0.08))
                fg_pixels[r][c] = col
            elif glow and mode == "truecolor":
                near1 = any(
                    0 <= r + dr < h and 0 <= c + dc < w and on_mask[r + dr][c + dc]
                    for dr in (-1, 0, 1)
                    for dc in (-1, 0, 1)
                    if (dr != 0 or dc != 0)
                )
                if near1:
                    halo_bg[r][c] = blend_rgb(grad, bg_rgb, 0.35)
                else:
                    near2 = any(
                        0 <= r + dr < h and 0 <= c + dc < w and on_mask[r + dr][c + dc]
                        for dr in (-2, -1, 0, 1, 2)
                        for dc in (-2, -1, 0, 1, 2)
                        if 1 < abs(dr) + abs(dc) <= 2
                    )
                    if near2:
                        halo_bg[r][c] = blend_rgb(grad, bg_rgb, 0.12)

    num_rows = (h + 1) // 2
    out = Text()
    for r in range(num_rows):
        r1, r2 = r * 2, r * 2 + 1
        for c in range(w):
            f1 = fg_pixels[r1][c] if r1 < h else None
            f2 = fg_pixels[r2][c] if r2 < h else None
            b1 = halo_bg[r1][c] if r1 < h else None
            b2 = halo_bg[r2][c] if r2 < h else None

            if f1 is not None and f2 is not None:
                c1_r, c2_r = _resolve_color(f1, mode), _resolve_color(f2, mode)
                if f1 == f2:
                    out.append("\u2588", style=Style(color=c1_r))
                else:
                    out.append("\u2580", style=Style(color=c1_r, bgcolor=c2_r))
            elif f1 is not None:
                c1_r = _resolve_color(f1, mode)
                bg_c = _resolve_color(b2, mode) if b2 is not None else None
                out.append("\u2580", style=Style(color=c1_r, bgcolor=bg_c))
            elif f2 is not None:
                c2_r = _resolve_color(f2, mode)
                bg_c = _resolve_color(b1, mode) if b1 is not None else None
                out.append("\u2584", style=Style(color=c2_r, bgcolor=bg_c))
            else:
                bg_mix = b1 or b2
                bg_c = _resolve_color(bg_mix, mode) if bg_mix is not None else None
                out.append(" ", style=Style(bgcolor=bg_c) if bg_c else None)
        if r < num_rows - 1:
            out.append("\n")
    return out


def shift_grid_vertical(grid: Sequence[str], dy: int) -> List[str]:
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
    """Squash 2x2 eyes into a crisp 1px line inside the black face visor."""
    out: List[str] = []
    for idx, row in enumerate(grid):
        chars = list(row)
        if idx == 5:
            for col in range(min(3, len(chars)), min(10, len(chars))):
                if chars[col] in ("O", "W", "C", "M", "G", "R", "U"):
                    chars[col] = "#"
        elif idx == 6:
            # Squash remaining eye row to crisp 1px blink slit ('S' steel or amber tint)
            for col in range(min(3, len(chars)), min(10, len(chars))):
                if chars[col] in ("O", "W", "C", "M", "G", "R", "U"):
                    chars[col] = "S"
        out.append("".join(chars))
    return out


def apply_eye_focus_shift(grid: Sequence[str], look_dir: str) -> List[str]:
    """Shift iris pixels 1px horizontally/vertically toward focused HUD rail."""
    if look_dir in ("", "center"):
        return list(grid)
    dx = -1 if look_dir == "left" else (1 if look_dir == "right" else 0)
    dy = 1 if look_dir == "down" else 0
    if dx == 0 and dy == 0:
        return list(grid)
    rows = [list(r) for r in grid]
    # Only nudge inside face visor (rows 4..7, cols 3..9)
    new_rows = [list(r) for r in rows]
    eye_chars = ("O", "W", "C", "M", "G", "R")
    for r in range(5, min(8, len(rows))):
        for c in range(3, min(10, len(rows[r]))):
            if rows[r][c] in eye_chars:
                new_rows[r][c] = "#"
    for r in range(5, min(8, len(rows))):
        for c in range(3, min(10, len(rows[r]))):
            if rows[r][c] in eye_chars:
                nr = max(5, min(7, r + dy))
                nc = max(3, min(9, c + dx))
                if nr < len(new_rows) and nc < len(new_rows[nr]):
                    new_rows[nr][nc] = rows[r][c]
    return ["".join(r) for r in new_rows]


def apply_antenna_blink(grid: Sequence[str], phase_on: bool) -> List[str]:
    out = list(grid)
    if not out:
        return out
    chars = list(out[0])
    if len(chars) >= 8:
        chars[6] = "C" if phase_on else "S"
        chars[7] = "C" if phase_on else "S"
        out[0] = "".join(chars)
    return out


def apply_voice_equalizer(grid: Sequence[str], t_sec: float) -> List[str]:
    """Turn the 4 chest/mouth LEDs into a pulsing equalizer while tokens stream."""
    out = list(grid)
    if len(out) <= 11:
        return out
    levels = [int((math.sin(t_sec * 12.0 + i * 1.4) + 1.0) * 1.5) for i in range(4)]
    cols = ("=", "C", "O", "G")
    row11 = list((out[11] + " " * 16)[:16])
    # Replace chest status positions cleanly (cols 4, 6, 8, 10)
    for idx, col_idx in enumerate((4, 6, 8, 10)):
        row11[col_idx] = cols[min(3, levels[idx])]
    out[11] = "".join(row11)
    return out


def dissolve_grids(prev_grid: Sequence[str], next_grid: Sequence[str], step: int, total_steps: int = 3) -> List[str]:
    if total_steps <= 1 or step >= total_steps:
        return list(next_grid)
    rows = max(len(prev_grid), len(next_grid))
    cols = max(max((len(r) for r in prev_grid), default=0), max((len(r) for r in next_grid), default=0))
    threshold = int(((step + 1) / (total_steps + 1)) * 8)
    blended: List[str] = []
    for r in range(rows):
        p_row = (prev_grid[r] if r < len(prev_grid) else "").ljust(cols)
        n_row = (next_grid[r] if r < len(next_grid) else "").ljust(cols)
        t_row = _DISSOLVE_THRESHOLDS[r % len(_DISSOLVE_THRESHOLDS)]
        blended.append("".join(n_row[c] if t_row[c % len(t_row)] < threshold else p_row[c] for c in range(cols)))
    return blended


def extract_mini_face(grid: Sequence[str]) -> List[str]:
    """Crop the 8x8 visor+antenna area for the compact MINI presence (renders 8x4 cells)."""
    rows = []
    for r in range(8):
        line = (grid[r] if r < len(grid) else "").ljust(16)
        rows.append(line[2:10])
    return rows


class SpriteLibrary:
    """Loads sprite JSON packs from `src/ui/pixel/sprites/` with caching."""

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
        ] or [SpriteFrame(duration_ms=400, grid=[])]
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
        bmp = load_wordmark_bitmap(scale=1, base_dir=self.base_dir)
        color_grid = ["".join("C" if ch == "#" else " " for ch in r) for r in bmp]
        self._logo_cache = SpriteAnimation(
            name="apex_wordmark",
            width=len(color_grid[0]) if color_grid else 23,
            height=len(color_grid),
            frames=[SpriteFrame(duration_ms=900, grid=color_grid)],
            ascii_fallback="APEX",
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
    Time-based monotonic mascot animator supporting:
    - 3.0s breathing cycle, 3-7s randomized blink (2x2 amber eyes -> 1px slit)
    - antenna pulse, focus-tracking 1px eye shift, 4-LED voice equalizer when streaming
    - 3-frame dissolve transitions across cognitive states
    - FULL (16x8) and MINI (8x4) rendering modes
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
        self.look_dir: str = "center"  # center | left | right | down
        self.streaming_voice: bool = False

        self._elapsed_ms: float = 0.0
        self._time_sec: float = 0.0
        self._blink_countdown_ms: float = self._next_blink_interval_ms()
        self._blinking_ms: float = 0.0
        self._prev_grid: Optional[List[str]] = None
        self._tween_step: int = 0
        self._tween_elapsed_ms: float = 0.0
        self._tween_total_steps: int = 3
        self._last_bob: int = 0
        self._last_antenna: bool = True

    def _next_blink_interval_ms(self) -> float:
        return self._rng.uniform(3000.0, 7000.0)

    def current_raw_grid(self, frame_idx: Optional[int] = None) -> List[str]:
        anim = self.library.get_mascot(self.state)
        idx = self.frame_index if frame_idx is None else frame_idx
        return list(anim.frames[idx % len(anim.frames)].grid)

    def set_focus_direction(self, look_dir: str) -> bool:
        if look_dir != self.look_dir:
            self.look_dir = look_dir
            return True
        return False

    def set_state(self, new_state: str, *, hard_cut: bool = False) -> bool:
        target = new_state.lower().strip() or "focus"
        if target == self.state:
            return False
        if not self.reduced_motion and not hard_cut:
            self._prev_grid = self.current_raw_grid()
            self._tween_step = 0
            self._tween_elapsed_ms = 0.0
        else:
            self._prev_grid = None
        self.state = target
        self.frame_index = 0
        self._elapsed_ms = 0.0
        return True

    def advance(self, dt_ms: float) -> bool:
        if self.reduced_motion or dt_ms <= 0:
            return False

        dirty = False
        self._time_sec += dt_ms / 1000.0
        anim = self.library.get_mascot(self.state)
        cur_frame = anim.frames[self.frame_index % len(anim.frames)]

        if self._prev_grid is not None:
            self._tween_elapsed_ms += dt_ms
            new_step = int(self._tween_elapsed_ms // 55.0)
            if new_step != self._tween_step:
                self._tween_step = new_step
                dirty = True
            if self._tween_step >= self._tween_total_steps:
                self._prev_grid = None
                dirty = True

        self._elapsed_ms += dt_ms
        if len(anim.frames) > 1 and self._elapsed_ms >= max(60, cur_frame.duration_ms):
            self._elapsed_ms = 0.0
            self.frame_index = (self.frame_index + 1) % len(anim.frames)
            dirty = True

        # 3.0s smooth breathing cadence
        bob = 1 if math.sin(self._time_sec * (2.0 * math.pi / 3.0)) > 0.35 else 0
        if bob != self._last_bob:
            self._last_bob = bob
            dirty = True

        # Antenna pulse (~0.8s)
        antenna_on = (int(self._time_sec * 1.4) % 2) == 0
        if antenna_on != self._last_antenna:
            self._last_antenna = antenna_on
            dirty = True

        # Equalizer active while streaming
        if self.streaming_voice:
            dirty = True

        # Blink every 3-7s for 140ms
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

    def composite_grid(self, *, frame_zero_exact: bool = False) -> List[str]:
        anim = self.library.get_mascot(self.state)
        if frame_zero_exact or self.reduced_motion:
            return list(anim.frames[0].grid)

        grid = self.current_raw_grid()
        if self._prev_grid is not None:
            return dissolve_grids(self._prev_grid, grid, self._tween_step, self._tween_total_steps)

        if self.state != "sleeping":
            grid = apply_antenna_blink(grid, self._last_antenna)
            grid = apply_eye_focus_shift(grid, self.look_dir)
            if self.streaming_voice:
                grid = apply_voice_equalizer(grid, self._time_sec)
            if self._last_bob == 1:
                grid = shift_grid_vertical(grid, 1)
            if self._blinking_ms > 0:
                grid = apply_blink(grid)
        return grid

    def render(
        self,
        *,
        color_mode: Optional[str] = None,
        theme_name: str = "armory",
        frame_zero_exact: bool = False,
        mini: bool = False,
        scanline_rows: Optional[int] = None,
    ) -> Text:
        anim = self.library.get_mascot(self.state)
        grid = self.composite_grid(frame_zero_exact=frame_zero_exact)
        if scanline_rows is not None and scanline_rows < len(grid):
            grid = [row if idx < scanline_rows else (" " * len(row)) for idx, row in enumerate(grid)]
        if mini:
            grid = extract_mini_face(grid)

        return render_grid(
            grid,
            color_mode=color_mode,
            state=self.state,
            theme_name=theme_name,
            ascii_fallback=anim.ascii_fallback,
            eye_glow=(not frame_zero_exact and not mini),
        )
