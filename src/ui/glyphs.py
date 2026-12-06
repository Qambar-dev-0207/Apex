"""
Single canonical glyph table for APEX Armory HUD v2.

Rule: Every single glyph exported here MUST have `rich.cells.cell_len(g) == 1`.
No emoji, no ambiguous-width symbols, and no inline box/icon literals scattered
through widgets.
"""

from __future__ import annotations

from typing import Dict, Tuple

from rich.cells import cell_len

# Core single-cell glyphs (verified cell_len == 1)
DOT_FILLED = "●"
DOT_HOLLOW = "○"
DOT_BULLET = "•"
DOT_DIM = "·"
DIAMOND_FILLED = "◆"
DIAMOND_HOLLOW = "◇"
ARROW_RIGHT = "▸"
CHECK = "✓"
CROSS = "✗"
RETRY = "↻"
WARN_BANG = "!"

# Pills & gutters
PILL_LEFT = "▐"
PILL_RIGHT = "▌"
GUTTER_BAR = "▎"
PROMPT_ARROW = "❯"
CARET_BLOCK = "▌"
RETURN_KEY = "⏎"
CTRL_CARET = "^"

# Box drawing (inner rounded cards & outer square borders)
BOX_TL = "╭"
BOX_TR = "╮"
BOX_BL = "╰"
BOX_BR = "╯"
BOX_H = "─"
BOX_V = "│"
TREE_TEE = "├"
TREE_LAST = "└"
TREE_V = "│"
TREE_H = "─"

# Half-blocks (canonical wordmark & pixel sprites)
HALF_TOP = "▀"
HALF_BOT = "▄"
FULL_BLOCK = "█"
SHADE_LIGHT = "░"
SHADE_MED = "▒"
SHADE_DARK = "▓"

# Single unified spinner cycle & tool completion morph sequence
SPINNER_ORBIT: Tuple[str, ...] = ("◐", "◓", "◑", "◒")
TOOL_MORPH: Tuple[str, ...] = ("◦", "○", "●", "✓")
SPARK_LEVELS: Tuple[str, ...] = ("▁", "▂", "▃", "▄", "▅", "▆", "▇", "█")

ASCII_MAP: Dict[str, str] = {
    DOT_FILLED: "*",
    DOT_HOLLOW: "o",
    DOT_DIM: ".",
    DIAMOND_FILLED: "+",
    DIAMOND_HOLLOW: "-",
    ARROW_RIGHT: ">",
    CHECK: "+",
    CROSS: "x",
    RETRY: "~",
    PILL_LEFT: "[",
    PILL_RIGHT: "]",
    GUTTER_BAR: "|",
    PROMPT_ARROW: ">",
    CARET_BLOCK: "_",
    RETURN_KEY: "RET",
    BOX_TL: "+",
    BOX_TR: "+",
    BOX_BL: "+",
    BOX_BR: "+",
    BOX_H: "-",
    BOX_V: "|",
    HALF_TOP: "^",
    HALF_BOT: "_",
    FULL_BLOCK: "#",
    SHADE_LIGHT: ".",
    SHADE_MED: ":",
    SHADE_DARK: "#",
}

ALL_SINGLE_GLYPHS: Tuple[str, ...] = (
    DOT_FILLED,
    DOT_HOLLOW,
    DOT_BULLET,
    DOT_DIM,
    DIAMOND_FILLED,
    DIAMOND_HOLLOW,
    ARROW_RIGHT,
    CHECK,
    CROSS,
    RETRY,
    WARN_BANG,
    PILL_LEFT,
    PILL_RIGHT,
    GUTTER_BAR,
    PROMPT_ARROW,
    CARET_BLOCK,
    RETURN_KEY,
    BOX_TL,
    BOX_TR,
    BOX_BL,
    BOX_BR,
    BOX_H,
    BOX_V,
    TREE_TEE,
    TREE_LAST,
    HALF_TOP,
    HALF_BOT,
    FULL_BLOCK,
    SHADE_LIGHT,
    SHADE_MED,
    SHADE_DARK,
    *SPINNER_ORBIT,
    *TOOL_MORPH,
    *SPARK_LEVELS,
)


def g(glyph: str, ascii_mode: bool = False) -> str:
    """Return glyph or its clean ASCII substitute when `--ascii` is enabled."""
    if not ascii_mode:
        return glyph
    return ASCII_MAP.get(glyph, glyph)


def verify_all_glyphs() -> None:
    """Assert every glyph in `ALL_SINGLE_GLYPHS` is strictly 1 terminal cell wide."""
    for ch in ALL_SINGLE_GLYPHS:
        w = cell_len(ch)
        if w != 1:
            raise AssertionError(f"Glyph {ch!r} (U+{ord(ch):04X}) has cell_len={w}, expected 1")
