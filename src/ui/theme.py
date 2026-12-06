"""
Single source of truth for APEX Armory HUD v2.1 color tokens, WCAG contrast checks,
hue-bucket analysis, gradient/glow color math, and Unslop surface CSS.

Invariant: No other file under `src/ui/` should hardcode hex color literals.
"""

from __future__ import annotations

import colorsys
import os
import sys
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple


RgbTuple = Tuple[int, int, int]


@dataclass(frozen=True)
class ThemePalette:
    """Unslopped Mission Control color token set."""

    name: str
    label: str
    bg: str              # Base canvas (#0a0e14)
    panel: str           # Region surface (#0f1620)
    panel_alt: str       # Raised header/composer surface (#141d2a)
    border: str          # Unfocused dim hairline (used only on active composer/focus)
    border_focus: str    # Primary focus cyan (#00e5ff)
    text: str            # L1 primary neutral (#e6edf5)
    text_secondary: str  # L2 secondary neutral (#a5b1be)
    muted: str           # L3 muted neutral (#84909d — S < 0.20 neutral, WCAG >= 4.5 on #141d2a)
    muted_dim: str       # Subtle neutral dim track/quiet-matrix tint (S < 0.26)
    primary: str         # Primary / focus cyan (#00e5ff)
    accent: str          # Compatibility alias strictly mapped to primary (amber is NOT an accent)
    secondary: str       # Brand gradient endpoint ONLY (#ff3df2)
    success: str         # Health OK threshold (#3ddc97)
    warn: str            # Health WARN threshold (#f5a524)
    danger: str          # Health DANGER threshold (#ff5d6c)

    def text_surface_pairs(self) -> List[Tuple[str, str, str]]:
        """Every fg/bg text pair rendered cleanly in HUD panels (WCAG >= 4.5)."""
        pairs: List[Tuple[str, str, str]] = []
        for fg_name, fg_hex in (
            ("text", self.text),
            ("text_secondary", self.text_secondary),
            ("muted", self.muted),
            ("primary", self.primary),
            ("success", self.success),
            ("warn", self.warn),
            ("danger", self.danger),
        ):
            for bg_name, bg_hex in (
                ("bg", self.bg),
                ("panel", self.panel),
                ("panel_alt", self.panel_alt),
            ):
                pairs.append((f"{fg_name}/{bg_name}", fg_hex, bg_hex))
        return pairs

    def decorative_pairs(self) -> List[Tuple[str, str, str]]:
        """Decorative border & brand-gradient pairs (WCAG >= 3.0)."""
        return [
            ("border_focus/panel", self.border_focus, self.panel),
            ("secondary/panel", self.secondary, self.panel),
        ]


THEMES: Dict[str, ThemePalette] = {
    "armory": ThemePalette(
        name="armory",
        label="MISSION CONTROL",
        bg="#0a0e14",
        panel="#0f1620",
        panel_alt="#141d2a",
        border="#1f2b3a",
        border_focus="#00e5ff",
        text="#e6edf5",
        text_secondary="#a5b1be",
        muted="#84909d",
        muted_dim="#3a434e",
        primary="#00e5ff",
        accent="#00e5ff",
        secondary="#ff3df2",
        success="#3ddc97",
        warn="#f5a524",
        danger="#ff5d6c",
    ),
    "high-contrast": ThemePalette(
        name="high-contrast",
        label="HIGH-CONTRAST",
        bg="#05070a",
        panel="#0c1017",
        panel_alt="#141a24",
        border="#9fb0c3",
        border_focus="#00ffff",
        text="#ffffff",
        text_secondary="#d8e3ee",
        muted="#a3b1bf",
        muted_dim="#49535e",
        primary="#00ffff",
        accent="#00ffff",
        secondary="#ff66ff",
        success="#4dff94",
        warn="#ffd166",
        danger="#ff6677",
    ),
    "colorblind-safe": ThemePalette(
        name="colorblind-safe",
        label="COLORBLIND-SAFE",
        bg="#0a0e14",
        panel="#0f1620",
        panel_alt="#141d2a",
        border="#2a394a",
        border_focus="#56b4e9",
        text="#e6edf5",
        text_secondary="#b2c2d4",
        muted="#8694a4",
        muted_dim="#3d4652",
        primary="#56b4e9",
        accent="#56b4e9",
        secondary="#e088ba",
        success="#2ac396",
        warn="#f0a830",
        danger="#ff8040",
    ),
    "obsidian": ThemePalette(
        name="obsidian",
        label="OBSIDIAN",
        bg="#050607",
        panel="#0b0e12",
        panel_alt="#12171e",
        border="#1c232d",
        border_focus="#00e5ff",
        text="#f5f3ef",
        text_secondary="#b4bcc6",
        muted="#85909d",
        muted_dim="#3a424c",
        primary="#00e5ff",
        accent="#00e5ff",
        secondary="#ff3df2",
        success="#3ddc97",
        warn="#f5a524",
        danger="#ff5d6c",
    ),
}

THEME_ORDER = ["armory", "high-contrast", "colorblind-safe", "obsidian"]

# Centralized RGB palette for 16x16, 8x4, and 8x8 sprites.
# Mascot's amber eyes (#ffb000) stay strictly inside the robot sprite.
PIXEL_RGB_PALETTE: Dict[str, Optional[RgbTuple]] = {
    " ": None,
    ".": (215, 198, 178),
    "=": (160, 140, 120),
    "#": (20, 24, 32),
    "O": (245, 165, 36),    # Amber eyes / single antenna tip
    "W": (230, 237, 245),   # L1 highlight
    "R": (255, 93, 108),    # Semantic danger (#ff5d6c)
    "G": (61, 220, 151),    # Semantic ok (#3ddc97)
    "C": (0, 229, 255),     # Primary cyan (#00e5ff)
    "B": (40, 100, 210),
    "U": (245, 165, 36),
    "M": (255, 61, 242),    # Brand magenta (#ff3df2)
    "D": (20, 29, 42),      # Raised surface
    "S": (132, 144, 157),   # Muted neutral
}

STATE_TINTS: Dict[str, Dict[str, str]] = {
    "focus": {"accent_token": "primary", "pulse": ""},
    "coding": {"accent_token": "primary", "pulse": ""},
    "thinking": {"accent_token": "primary", "pulse": "O->C"},
    "learning": {"accent_token": "success", "pulse": ""},
    "building": {"accent_token": "primary", "pulse": ""},
    "analyzing": {"accent_token": "primary", "pulse": ""},
    "deploying": {"accent_token": "primary", "pulse": ""},
    "connected": {"accent_token": "primary", "pulse": ""},
    "happy": {"accent_token": "success", "pulse": ""},
    "listening": {"accent_token": "primary", "pulse": "O->C"},
    "writing": {"accent_token": "text", "pulse": ""},
    "reading": {"accent_token": "primary", "pulse": ""},
    "teaching": {"accent_token": "primary", "pulse": ""},
    "idle": {"accent_token": "primary", "pulse": ""},
    "healing": {"accent_token": "success", "pulse": "O->G"},
    "evolving": {"accent_token": "primary", "pulse": "O->C"},
    "alert": {"accent_token": "danger", "pulse": "O->R"},
    "sleeping": {"accent_token": "muted", "pulse": "O->S"},
}


def get_theme(name: str = "armory") -> ThemePalette:
    return THEMES.get(name, THEMES["armory"])


def next_theme_name(current: str) -> str:
    try:
        idx = THEME_ORDER.index(current)
    except ValueError:
        return THEME_ORDER[0]
    return THEME_ORDER[(idx + 1) % len(THEME_ORDER)]


def hex_to_rgb(hex_color: str) -> RgbTuple:
    clean = hex_color.strip().lstrip("#")
    if len(clean) != 6:
        return (230, 237, 245)
    return (int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16))


def rgb_to_hex(rgb: RgbTuple) -> str:
    r = max(0, min(255, int(round(rgb[0]))))
    g = max(0, min(255, int(round(rgb[1]))))
    b = max(0, min(255, int(round(rgb[2]))))
    return f"#{r:02x}{g:02x}{b:02x}"


def blend_rgb(fg: RgbTuple, bg: RgbTuple, alpha: float) -> RgbTuple:
    a = max(0.0, min(1.0, alpha))
    return (
        int(round(fg[0] * a + bg[0] * (1.0 - a))),
        int(round(fg[1] * a + bg[1] * (1.0 - a))),
        int(round(fg[2] * a + bg[2] * (1.0 - a))),
    )


def blend_hex(fg_hex: str, bg_hex: str, alpha: float) -> str:
    return rgb_to_hex(blend_rgb(hex_to_rgb(fg_hex), hex_to_rgb(bg_hex), alpha))


def interpolate_rgb(c1: RgbTuple, c2: RgbTuple, t: float) -> RgbTuple:
    u = max(0.0, min(1.0, t))
    return (
        int(round(c1[0] + (c2[0] - c1[0]) * u)),
        int(round(c1[1] + (c2[1] - c1[1]) * u)),
        int(round(c1[2] + (c2[2] - c1[2]) * u)),
    )


def interpolate_hex(c1_hex: str, c2_hex: str, t: float) -> str:
    return rgb_to_hex(interpolate_rgb(hex_to_rgb(c1_hex), hex_to_rgb(c2_hex), t))


def _srgb_linearize(channel: int) -> float:
    c = channel / 255.0
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4


def relative_luminance(hex_color: str) -> float:
    r, g, b = hex_to_rgb(hex_color)
    return 0.2126 * _srgb_linearize(r) + 0.7152 * _srgb_linearize(g) + 0.0722 * _srgb_linearize(b)


def wcag_contrast_ratio(fg_hex: str, bg_hex: str) -> float:
    l1 = relative_luminance(fg_hex)
    l2 = relative_luminance(bg_hex)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def hue_bucket_30(hex_color: str) -> Optional[int]:
    """
    Return the 30-degree HSV hue bucket (0..11) for non-neutral colors, or None
    for neutral colors (low saturation / dark background tones).
    """
    r, g, b = hex_to_rgb(hex_color)
    h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
    if s < 0.28 or v < 0.20:
        return None
    return int((h * 360.0) // 30.0) % 12


def detect_color_mode(force_ascii: bool = False) -> str:
    if force_ascii or os.environ.get("APEX_ASCII") == "1" or os.environ.get("NO_COLOR"):
        return "ascii"
    colorterm = os.environ.get("COLORTERM", "").lower()
    if colorterm in ("truecolor", "24bit") or os.environ.get("WT_SESSION"):
        return "truecolor"
    term = os.environ.get("TERM", "").lower()
    if "256color" in term:
        return "256"
    if term in ("dumb", "unknown") and os.name != "nt":
        return "ascii"
    if "xterm" in term or "screen" in term or "vt100" in term:
        return "16"
    if os.name == "nt":
        return "truecolor"
    return "256" if sys.stdout.isatty() else "16"


def rgb_to_ansi_256(r: int, g: int, b: int) -> int:
    if r == g == b:
        if r < 8:
            return 16
        if r > 248:
            return 231
        return round(((r - 8) / 247) * 24) + 232
    ri = round(r / 255 * 5)
    gi = round(g / 255 * 5)
    bi = round(b / 255 * 5)
    return 16 + (36 * ri) + (6 * gi) + bi


def build_hud_css(theme: ThemePalette) -> str:
    """
    Unslopped v2.1 CSS:
    - NO outer border on Screen, NO bordered message cards, NO resting rail borders.
    - Regions separated cleanly by surface tint (#0a0e14 / #0f1620 / #141d2a) + 1-cell gutters.
    - Borders ONLY on focused element and focused composer.
    - Right rail never scrolls (`overflow-y: hidden`); center scrollbar is 1 col wide.
    """
    return f"""
Screen {{
    background: {theme.bg};
    color: {theme.text};
    layout: vertical;
    border: none;
    overflow-x: hidden;
}}

HeaderBar {{
    dock: top;
    height: 1;
    background: {theme.panel_alt};
    border: none;
    padding: 0 1;
    overflow-x: hidden;
}}

InputBar {{
    dock: bottom;
    height: auto;
    min-height: 4;
    max-height: 13;
    background: {theme.bg};
    border: none;
    padding: 0 1;
    overflow-x: hidden;
}}

#walker-track {{
    height: 2;
    width: 1fr;
    background: {theme.bg};
    overflow-x: hidden;
}}

#composer-box {{
    height: auto;
    background: {theme.panel_alt};
    border: round {theme.panel_alt};
    padding: 0 1;
}}

#composer-box:focus-within {{
    border: round {theme.primary};
}}

#hud-body {{
    height: 1fr;
    width: 1fr;
    background: {theme.bg};
    overflow-x: hidden;
    overflow-y: hidden;
}}

#hero-stage {{
    height: 1fr;
    width: 1fr;
    align: center middle;
    content-align: center middle;
    background: {theme.bg};
    padding: 1 2;
    overflow: hidden;
}}

#hud-grid {{
    layout: grid;
    grid-size: 3 1;
    grid-columns: 24 1fr 24;
    grid-gutter: 1;
    height: 1fr;
    padding: 1 1 0 1;
    overflow-x: hidden;
    display: none;
}}

#hud-grid.active {{
    display: block;
}}

#hero-stage.hidden {{
    display: none;
}}

#hud-grid.compact {{
    grid-size: 2 1;
    grid-columns: 22 1fr;
}}

#hud-grid.compact #right-rail {{
    display: none;
}}

#hud-grid.narrow {{
    layout: vertical;
    grid-size: 1 1;
    padding: 0 1;
}}

#left-rail {{
    height: 1fr;
    background: {theme.panel};
    padding: 1 1;
    overflow: hidden;
}}

#center-rail {{
    height: 1fr;
    background: {theme.bg};
    overflow-y: hidden;
    overflow-x: hidden;
}}

#right-rail {{
    height: 1fr;
    background: {theme.panel};
    padding: 1 1;
    overflow: hidden;
}}

#reasoning-stream-panel {{
    height: 1fr;
    background: {theme.bg};
    border: none;
    padding: 0 1;
    scrollbar-size-vertical: 1;
    scrollbar-color: {theme.muted} {theme.panel};
    scrollbar-background: {theme.panel};
}}

#reasoning-stream-panel:focus {{
    border: round {theme.primary};
}}

.hud-panel {{
    background: {theme.panel};
    border: none;
    padding: 0;
    margin-bottom: 1;
    width: 1fr;
    height: auto;
    overflow: hidden;
}}

.hud-panel:focus-within, .hud-panel:focus {{
    background: {theme.panel_alt};
    border: round {theme.primary};
}}

.hud-panel.maximized {{
    width: 1fr;
    height: 1fr;
}}

.hud-panel.collapsed {{
    height: 1;
    min-height: 1;
    max-height: 1;
    overflow: hidden;
}}

.narrow-hidden {{
    display: none;
}}

DebugPane {{
    dock: bottom;
    height: 7;
    display: none;
    background: {theme.panel_alt};
    border-top: solid {theme.primary};
    padding: 0 1;
    overflow-y: auto;
    overflow-x: hidden;
}}

DebugPane.open {{
    display: block;
}}

ErrorBanner {{
    height: auto;
    display: none;
    background: {theme.panel_alt};
    border: none;
    color: {theme.danger};
    padding: 0 1;
}}

ErrorBanner.visible {{
    display: block;
}}

ErrorBanner.recovered {{
    color: {theme.success};
}}

ToastCenter {{
    layer: overlay;
    dock: top;
    align: right top;
    width: 40;
    height: auto;
    margin: 2 2 0 0;
    background: transparent;
}}

CommandPalette {{
    layer: overlay;
    align: center middle;
    background: {theme.bg} 65%;
}}

#palette-card {{
    width: 66;
    max-width: 94%;
    max-height: 22;
    background: {theme.panel_alt};
    border: round {theme.primary};
    padding: 1 2;
}}

ToolCallApproval {{
    align: center middle;
    background: {theme.bg} 70%;
}}

#approval-card {{
    width: 70;
    max-width: 94%;
    height: auto;
    background: {theme.panel_alt};
    border: round {theme.primary};
    padding: 1 2;
}}

#approval-card.pulse-alt {{
    border: round {theme.warn};
}}

#help-card {{
    width: 72;
    max-width: 94%;
    height: auto;
    background: {theme.panel_alt};
    border: round {theme.primary};
    padding: 1 2;
}}
"""
