"""
Single source of truth for APEX Armory HUD color tokens, terminal capability
detection, and theme switching (`armory`, `high-contrast`, `colorblind-safe`,
and `obsidian`).

Invariant: No other file under `src/ui/` should hardcode hex color literals.
"""

from __future__ import annotations

import os
import sys
from dataclasses import dataclass
from typing import Dict, Optional, Tuple


RgbTuple = Tuple[int, int, int]


@dataclass(frozen=True)
class ThemePalette:
    """Color token set for the Armory HUD and Textual CSS."""

    name: str
    label: str
    bg: str
    panel: str
    panel_alt: str
    border: str
    border_focus: str
    text: str
    muted: str
    primary: str
    accent: str
    secondary: str
    success: str
    danger: str

    def to_css_vars(self) -> Dict[str, str]:
        return {
            "apex-bg": self.bg,
            "apex-panel": self.panel,
            "apex-panel-alt": self.panel_alt,
            "apex-border": self.border,
            "apex-border-focus": self.border_focus,
            "apex-text": self.text,
            "apex-muted": self.muted,
            "apex-primary": self.primary,
            "apex-accent": self.accent,
            "apex-secondary": self.secondary,
            "apex-success": self.success,
            "apex-danger": self.danger,
        }


THEMES: Dict[str, ThemePalette] = {
    "armory": ThemePalette(
        name="armory",
        label="ARMORY",
        bg="#0a0e14",
        panel="#121923",
        panel_alt="#0f151e",
        border="#1f2b3a",
        border_focus="#00e5ff",
        text="#c9d6e2",
        muted="#5b6b7c",
        primary="#00e5ff",
        accent="#ffb000",
        secondary="#ff3df2",
        success="#39ff88",
        danger="#ff4d5e",
    ),
    "high-contrast": ThemePalette(
        name="high-contrast",
        label="HIGH-CONTRAST",
        bg="#000000",
        panel="#090909",
        panel_alt="#111111",
        border="#ffffff",
        border_focus="#00ffff",
        text="#ffffff",
        muted="#b8c4d0",
        primary="#00ffff",
        accent="#ffd700",
        secondary="#ff66ff",
        success="#00ff66",
        danger="#ff3344",
    ),
    "colorblind-safe": ThemePalette(
        name="colorblind-safe",
        label="COLORBLIND-SAFE",
        bg="#0a0e14",
        panel="#121923",
        panel_alt="#0f151e",
        border="#2a394a",
        border_focus="#56b4e9",
        text="#e6edf3",
        muted="#7d8e9f",
        primary="#56b4e9",
        accent="#e69f00",
        secondary="#cc79a7",
        success="#009e73",
        danger="#d55e00",
    ),
    "obsidian": ThemePalette(
        name="obsidian",
        label="OBSIDIAN",
        bg="#050607",
        panel="#0b0e12",
        panel_alt="#090b0f",
        border="#1c232d",
        border_focus="#ff4a16",
        text="#f5f3ef",
        muted="#7a828e",
        primary="#ff4a16",
        accent="#ffb000",
        secondary="#00e5ff",
        success="#39ff88",
        danger="#ff4d5e",
    ),
}

THEME_ORDER = ["armory", "high-contrast", "colorblind-safe", "obsidian"]


# Centralized RGB palette for 16x16 and 8x8 pixel sprites (never scattered in widgets).
# Compatible with ApexMascot._PALETTE plus extended cyberpunk Armory HUD codes.
PIXEL_RGB_PALETTE: Dict[str, Optional[RgbTuple]] = {
    " ": None,
    ".": (215, 198, 178),   # Tan body highlight
    "=": (160, 140, 120),   # Tan body seam / shadow
    "#": (20, 24, 32),      # Deep slate screen / outline
    "O": (255, 215, 0),     # Gold eyes / antenna tip
    "W": (245, 248, 252),   # Crisp white highlight
    "R": (255, 77, 94),     # Crimson alert
    "G": (57, 255, 136),    # Phosphor green
    "C": (0, 229, 255),     # Electric cyan
    "B": (40, 100, 210),    # Deep HUD blue
    "U": (255, 176, 0),     # Amber spark / flame
    "M": (255, 61, 242),    # Neon magenta / evolve DNA
    "D": (31, 43, 58),      # Armory panel steel
    "S": (91, 107, 124),    # Muted steel silver
}


# State -> optional palette override / tint mapping for mascot & status badges
STATE_TINTS: Dict[str, Dict[str, str]] = {
    "focus": {"accent_token": "primary", "pulse": "O->C"},
    "coding": {"accent_token": "primary", "pulse": ""},
    "thinking": {"accent_token": "secondary", "pulse": "O->M"},
    "learning": {"accent_token": "success", "pulse": ""},
    "building": {"accent_token": "accent", "pulse": ""},
    "analyzing": {"accent_token": "primary", "pulse": ""},
    "deploying": {"accent_token": "accent", "pulse": ""},
    "connected": {"accent_token": "primary", "pulse": ""},
    "happy": {"accent_token": "success", "pulse": ""},
    "listening": {"accent_token": "primary", "pulse": ""},
    "writing": {"accent_token": "text", "pulse": ""},
    "reading": {"accent_token": "primary", "pulse": ""},
    "teaching": {"accent_token": "accent", "pulse": ""},
    "idle": {"accent_token": "muted", "pulse": ""},
    "healing": {"accent_token": "success", "pulse": "O->G"},
    "evolving": {"accent_token": "secondary", "pulse": "O->M"},
    "alert": {"accent_token": "danger", "pulse": "O->R"},
    "sleeping": {"accent_token": "muted", "pulse": ""},
}


def get_theme(name: str = "armory") -> ThemePalette:
    """Return a ThemePalette by name, defaulting to `armory`."""
    return THEMES.get(name, THEMES["armory"])


def next_theme_name(current: str) -> str:
    """Cycle to the next theme identifier."""
    try:
        idx = THEME_ORDER.index(current)
    except ValueError:
        return THEME_ORDER[0]
    return THEME_ORDER[(idx + 1) % len(THEME_ORDER)]


def detect_color_mode(force_ascii: bool = False) -> str:
    """
    Detect terminal color capability without assuming truecolor support.
    Returns one of: 'truecolor' | '256' | '16' | 'ascii'.
    """
    if force_ascii or os.environ.get("APEX_ASCII") == "1":
        return "ascii"
    if os.environ.get("NO_COLOR"):
        return "ascii"

    colorterm = os.environ.get("COLORTERM", "").lower()
    if colorterm in ("truecolor", "24bit"):
        return "truecolor"
    if os.environ.get("WT_SESSION"):
        return "truecolor"

    term = os.environ.get("TERM", "").lower()
    if "256color" in term:
        return "256"
    if term in ("dumb", "unknown") and os.name != "nt":
        return "ascii"
    if "xterm" in term or "screen" in term or "vt100" in term:
        return "16"

    if os.name == "nt":
        # Windows 10/11 modern terminals support VT truecolor via ConPTY
        return "truecolor"
    return "256" if sys.stdout.isatty() else "16"


def hex_to_rgb(hex_color: str) -> RgbTuple:
    """Convert `#rrggbb` to an `(r, g, b)` integer tuple."""
    clean = hex_color.strip().lstrip("#")
    if len(clean) != 6:
        return (201, 214, 226)
    return (int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16))


def rgb_to_ansi_256(r: int, g: int, b: int) -> int:
    """Map RGB to the nearest xterm-256 color index."""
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
    """Generate the Armory HUD Textual stylesheet from ThemePalette tokens."""
    return f"""
Screen {{
    background: {theme.bg};
    color: {theme.text};
    layout: vertical;
}}

HeaderBar {{
    dock: top;
    height: 3;
    background: {theme.panel};
    border-bottom: solid {theme.border};
    padding: 0 1;
}}

InputBar {{
    dock: bottom;
    height: auto;
    min-height: 3;
    max-height: 7;
    background: {theme.panel};
    border-top: solid {theme.border};
    padding: 0 1;
}}

#hud-body {{
    height: 1fr;
    width: 1fr;
}}

#hud-grid {{
    layout: grid;
    grid-size: 3 1;
    grid-columns: 28 1fr 34;
    grid-gutter: 1;
    height: 1fr;
    padding: 0 1;
}}

#hud-grid.compact {{
    grid-size: 2 1;
    grid-columns: 26 1fr;
}}

#hud-grid.compact #right-rail {{
    display: none;
}}

#hud-grid.narrow {{
    layout: vertical;
    grid-size: 1 1;
}}

.hud-rail {{
    height: 1fr;
    overflow-y: auto;
}}

#center-rail {{
    height: 1fr;
}}

.hud-panel {{
    background: {theme.panel};
    border: round {theme.border};
    padding: 0 1;
    margin-bottom: 1;
}}

.hud-panel:focus-within, .hud-panel.-focused-panel {{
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

.hud-panel-title {{
    color: {theme.primary};
    text-style: bold;
}}

.hud-muted {{
    color: {theme.muted};
}}

.hud-accent {{
    color: {theme.accent};
}}

.hud-success {{
    color: {theme.success};
}}

.hud-danger {{
    color: {theme.danger};
}}

.hud-secondary {{
    color: {theme.secondary};
}}

.narrow-hidden {{
    display: none;
}}

ErrorBanner {{
    height: auto;
    display: none;
    background: {theme.panel_alt};
    border: heavy {theme.danger};
    color: {theme.danger};
    padding: 0 1;
}}

ErrorBanner.visible {{
    display: block;
}}

ErrorBanner.recovered {{
    border: heavy {theme.success};
    color: {theme.success};
}}

ToastCenter {{
    layer: overlay;
    dock: top;
    align: right top;
    width: 46;
    height: auto;
    margin: 3 2 0 0;
    background: transparent;
}}

CommandPalette {{
    layer: overlay;
    align: center middle;
    background: {theme.bg} 75%;
}}

#palette-card {{
    width: 68;
    max-height: 22;
    background: {theme.panel};
    border: heavy {theme.primary};
    padding: 1 2;
}}

ToolCallApproval {{
    align: center middle;
    background: {theme.bg} 80%;
}}

#approval-card {{
    width: 72;
    height: auto;
    background: {theme.panel};
    border: heavy {theme.accent};
    padding: 1 2;
}}

#help-card {{
    width: 74;
    height: auto;
    background: {theme.panel};
    border: heavy {theme.primary};
    padding: 1 2;
}}
"""
