"""
Single canonical glyph table for APEX Armory HUD v2.1.

Rule: Every glyph exported here MUST have `rich.cells.cell_len(g) == 1`, and MUST NOT
have East-Asian Wide/Fullwidth width (`W`/`F`) or emoji presentation.
Block elements, box-drawing chars, ●, and ◆ render single-width cleanly in
Windows Terminal and Unix terminals.
"""

from __future__ import annotations

import unicodedata
from typing import Dict, Tuple

from rich.cells import cell_len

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

PILL_LEFT = "▐"
PILL_RIGHT = "▌"
GUTTER_BAR = "▎"
PROMPT_ARROW = "❯"
CARET_BLOCK = "▌"
RETURN_KEY = "↵"
SHADOW_LINE = "▔"

BOX_TL = "╭"
BOX_TR = "╮"
BOX_BL = "╰"
BOX_BR = "╯"
BOX_H = "─"
BOX_V = "│"
TREE_TEE = "├"
TREE_LAST = "└"

HALF_TOP = "▀"
HALF_BOT = "▄"
FULL_BLOCK = "█"
SHADE_LIGHT = "░"
SHADE_MED = "▒"
SHADE_DARK = "▓"

SPINNER_ORBIT: Tuple[str, ...] = ("◐", "◓", "◑", "◒")
TOOL_MORPH: Tuple[str, ...] = ("◦", "○", "●", "✓")
SPARK_LEVELS: Tuple[str, ...] = ("▁", "▂", "▃", "▄", "▅", "▆", "▇", "█")
EIGHTH_BLOCKS: Tuple[str, ...] = (" ", "▏", "▎", "▍", "▌", "▋", "▊", "▉", "█")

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
    SHADOW_LINE: "-",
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
    SHADOW_LINE,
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
    *EIGHTH_BLOCKS[1:],
)


def g(glyph: str, ascii_mode: bool = False) -> str:
    if not ascii_mode:
        return glyph
    return ASCII_MAP.get(glyph, glyph)


def is_emoji_or_wide(ch: str) -> bool:
    if unicodedata.east_asian_width(ch) in ("W", "F"):
        return True
    cp = ord(ch)
    # Supplemental emoji / pictographs & classic color-emoji presentation symbols
    if 0x1F000 <= cp <= 0x1FAFF:
        return True
    if cp in (0x2705, 0x274C, 0x274E, 0x2728, 0x26A0, 0x26A1, 0x2757, 0x2753):
        return True
    return False


def verify_all_glyphs() -> None:
    """Assert every glyph has `cell_len == 1` and zero emoji-presentation or East-Asian Wide chars."""
    for ch in ALL_SINGLE_GLYPHS:
        w = cell_len(ch)
        if w != 1:
            raise AssertionError(f"Glyph {ch!r} (U+{ord(ch):04X}) has cell_len={w}, expected 1")
        if is_emoji_or_wide(ch):
            raise AssertionError(f"Glyph {ch!r} (U+{ord(ch):04X}) is emoji or East-Asian Wide")
