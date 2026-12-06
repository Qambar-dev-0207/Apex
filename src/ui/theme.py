"""
Single source of truth for APEX Armory HUD v2 color tokens, WCAG contrast checks,
gradient/glow color math, and terminal capability detection.

Invariant: No other file under `src/ui/` should hardcode hex color literals.
"""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple


RgbTuple = Tuple[int, int, int]


@dataclass(frozen=True)
class ThemePalette:
    """Mission-Control color token set for APEX Armory HUD v2."""

    name: str
    label: str
    bg: str           # Base screen canvas (#0a0e14)
    panel: str        # Standard panel surface (#0f1620)
    panel_alt: str    # Raised surface (#141d2a)
    border: str       # Dim resting border (#1f2b3a)
    border_focus: str # Focused cyan chrome
    text: str         # L1 crisp white-slate (#e6edf5)
    text_secondary: str  # L2 silver (#9fb0c3)
    muted: str        # L3 muted label (#788ba0 — WCAG >=4.5 on raised #141d2a)
    primary: str      # Chrome accent (cyan)
    accent: str       # Action / highlight / mascot eyes (amber)
    secondary: str    # Active gradient endpoint (magenta)
    success: str      # Semantic online green
    danger: str       # Semantic error/alert crimson

    def text_surface_pairs(self) -> List[Tuple[str, str, str]]:
        """Every fg/bg text pair used in HUD panels (must pass WCAG >= 4.5)."""
        pairs: List[Tuple[str, str, str]] = []
        for fg_name, fg_hex in (
            ("text", self.text),
            ("text_secondary", self.text_secondary),
            ("muted", self.muted),
            ("primary", self.primary),
            ("accent", self.accent),
            ("secondary", self.secondary),
            ("success", self.success),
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
        """Decorative border & focus pairs (should pass >= 3.0 for active focus/text)."""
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
        text_secondary="#9fb0c3",
        muted="#788ba0",
        primary="#00e5ff",
        accent="#ffb000",
        secondary="#ff66f4",
        success="#39ff88",
        danger="#ff6171",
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
        muted="#9fb0c3",
        primary="#00ffff",
        accent="#ffd700",
        secondary="#ff77ff",
        success="#4dff94",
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
        muted="#7e91a6",
        primary="#56b4e9",
        accent="#f0a830",
        secondary="#e088ba",
        success="#2ac396",
        danger="#ff8040",
    ),
    "obsidian": ThemePalette(
        name="obsidian",
        label="OBSIDIAN",
        bg="#050607",
        panel="#0b0e12",
        panel_alt="#12171e",
        border="#1c232d",
        border_focus="#ff7048",
        text="#f5f3ef",
        text_secondary="#b4bcc6",
        muted="#7c8794",
        primary="#ff7048",
        accent="#ffb000",
        secondary="#00e5ff",
        success="#39ff88",
        danger="#ff6171",
    ),
}

THEME_ORDER = ["armory", "high-contrast", "colorblind-safe", "obsidian"]

# Provider brand dots (strictly 1-cell colored dots per spec)
PROVIDER_DOT_COLORS: Dict[str, str] = {
    "gemini": "#00e5ff",
    "groq": "#39ff88",
    "mimo": "#ffb000",
    "minimax": "#c084fc",
    "openrouter": "#ff66f4",
    "openai": "#6ee7b7",
}


# Centralized RGB palette for 16x16 & 8x8 sprites
PIXEL_RGB_PALETTE: Dict[str, Optional[RgbTuple]] = {
    " ": None,
    ".": (215, 198, 178),
    "=": (160, 140, 120),
    "#": (20, 24, 32),
    "O": (255, 176, 0),     # Match amber highlight eyes (#ffb000)
    "W": (230, 237, 245),   # Match L1 white-slate (#e6edf5)
    "R": (255, 97, 113),    # Semantic crimson
    "G": (57, 255, 136),    # Semantic green
    "C": (0, 229, 255),     # Primary cyan chrome
    "B": (40, 100, 210),
    "U": (255, 176, 0),
    "M": (255, 102, 244),   # Magenta highlight
    "D": (20, 29, 42),      # Raised steel (#141d2a)
    "S": (120, 139, 160),   # Muted steel (#788ba0)
}

STATE_TINTS: Dict[str, Dict[str, str]] = {
    "focus": {"accent_token": "accent", "pulse": ""},
    "coding": {"accent_token": "accent", "pulse": ""},
    "thinking": {"accent_token": "secondary", "pulse": "O->M"},
    "learning": {"accent_token": "success", "pulse": ""},
    "building": {"accent_token": "accent", "pulse": ""},
    "analyzing": {"accent_token": "primary", "pulse": ""},
    "deploying": {"accent_token": "accent", "pulse": ""},
    "connected": {"accent_token": "primary", "pulse": ""},
    "happy": {"accent_token": "success", "pulse": ""},
    "listening": {"accent_token": "primary", "pulse": "O->C"},
    "writing": {"accent_token": "text", "pulse": ""},
    "reading": {"accent_token": "primary", "pulse": ""},
    "teaching": {"accent_token": "accent", "pulse": ""},
    "idle": {"accent_token": "accent", "pulse": ""},
    "healing": {"accent_token": "success", "pulse": "O->G"},
    "evolving": {"accent_token": "secondary", "pulse": "O->M"},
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
    """Alpha-blend `fg_hex` onto `bg_hex` (used for 35% & 12% faked glow halos)."""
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
    return (
        0.2126 * _srgb_linearize(r)
        + 0.7152 * _srgb_linearize(g)
        + 0.0722 * _srgb_linearize(b)
    )


def wcag_contrast_ratio(fg_hex: str, bg_hex: str) -> float:
    l1 = relative_luminance(fg_hex)
    l2 = relative_luminance(bg_hex)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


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
    Generate v2 Mission Control Textual CSS:
    - Square outer frame on Screen + TopBar + Footer
    - Rounded borders (`round`) on inner HUD cards
    - Depth via surfaces (#0a0e14 -> #0f1620 -> #141d2a), 1-cell padding, 1-row gap
    - Strict width containment (`overflow-x: hidden`) so right borders never clip
    """
    return f"""
Screen {{
    background: {theme.bg};
    color: {theme.text};
    layout: vertical;
    border: solid {theme.border};
    overflow-x: hidden;
}}

HeaderBar {{
    dock: top;
    height: 6;
    background: {theme.panel};
    border-bottom: solid {theme.border};
    padding: 0 1;
    overflow-x: hidden;
}}

InputBar {{
    dock: bottom;
    height: auto;
    min-height: 4;
    max-height: 11;
    background: {theme.panel};
    border-top: solid {theme.border};
    padding: 0 1;
    overflow-x: hidden;
}}

#composer-box {{
    height: auto;
    background: {theme.panel_alt};
    border: round {theme.border};
    padding: 0 1;
}}

#composer-box.flash-submit {{
    border: round {theme.primary};
}}

#hud-body {{
    height: 1fr;
    width: 1fr;
    background: {theme.bg};
    overflow-x: hidden;
}}

#hud-grid {{
    layout: grid;
    grid-size: 3 1;
    grid-columns: 24 1fr 30;
    grid-gutter: 1;
    height: 1fr;
    padding: 1 1 0 1;
    overflow-x: hidden;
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

.hud-rail {{
    height: 1fr;
    overflow-y: auto;
    overflow-x: hidden;
}}

#center-rail {{
    height: 1fr;
    overflow-x: hidden;
}}

.hud-panel {{
    background: {theme.panel};
    border: round {theme.border};
    padding: 0 1;
    margin-bottom: 1;
    width: 1fr;
    overflow-x: hidden;
}}

.hud-panel:focus-within, .hud-panel:focus {{
    background: {theme.panel_alt};
    border: round {theme.border_focus};
}}

.hud-panel.maximized {{
    width: 1fr;
    height: 1fr;
}}

.hud-panel.collapsed {{
    height: 3;
    min-height: 3;
    max-height: 3;
    overflow: hidden;
}}

.narrow-hidden {{
    display: none;
}}

DebugPane {{
    dock: bottom;
    height: 8;
    display: none;
    background: {theme.panel_alt};
    border-top: solid {theme.accent};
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
    border: round {theme.danger};
    color: {theme.danger};
    padding: 0 1;
}}

ErrorBanner.visible {{
    display: block;
}}

ErrorBanner.recovered {{
    border: round {theme.success};
    color: {theme.success};
}}

ToastCenter {{
    layer: overlay;
    dock: top;
    align: right top;
    width: 44;
    height: auto;
    margin: 6 2 0 0;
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
    border: round {theme.border_focus};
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
    border: round {theme.accent};
    padding: 1 2;
}}

#approval-card.pulse-alt {{
    border: round {theme.secondary};
}}

#help-card {{
    width: 72;
    max-width: 94%;
    height: auto;
    background: {theme.panel_alt};
    border: round {theme.border_focus};
    padding: 1 2;
}}
"""
