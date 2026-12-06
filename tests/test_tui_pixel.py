"""Phase 2 verification: theme single-source-of-truth, pixel engine, and 18 mascot poses."""

from __future__ import annotations

import random
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.core.animations import ApexMascot
from src.ui.pixel.engine import MascotAnimator, SpriteLibrary, dissolve_grids, render_grid
from src.ui.pixel.preview import main as preview_main
from src.ui.theme import THEME_ORDER, detect_color_mode, get_theme, next_theme_name

ALL_18_STATES = [
    "focus",
    "coding",
    "thinking",
    "learning",
    "building",
    "analyzing",
    "deploying",
    "connected",
    "happy",
    "excited",
    "focused",
    "determined",
    "curious",
    "proud",
    "healing",
    "evolving",
    "alert",
    "sleeping",
]


def test_legacy_apex_mascot_all_18_states():
    for state in ALL_18_STATES:
        ascii_art = ApexMascot.get_ascii(state)
        assert ascii_art and len(ascii_art) > 10
        text = ApexMascot.render_blockart(state)
        plain = text.plain
        assert len(plain.splitlines()) >= 7


def test_sprite_library_assets_and_modes():
    lib = SpriteLibrary()
    states = lib.available_mascot_states()
    for state in ALL_18_STATES:
        assert state in states
        anim = lib.get_mascot(state)
        assert len(anim.frames) >= 2
        for mode in ("truecolor", "256", "16", "ascii"):
            rendered = render_grid(
                anim.frames[0].grid,
                color_mode=mode,
                state=state,
                ascii_fallback=anim.ascii_fallback,
            )
            assert rendered.plain.strip()

    logo = lib.get_logo()
    assert len(logo.frames) >= 1
    assert "APEX" in render_grid(logo.frames[0].grid, color_mode="ascii", ascii_fallback=logo.ascii_fallback).plain

    for icon in ("brain", "memory", "shield", "network", "wrench", "dna", "coin", "mcp"):
        grid, fallback = lib.get_icon(icon)
        assert len(grid) == 8
        assert fallback

    for role in ("researcher", "file", "coder"):
        av = lib.get_swarm_avatar(role)
        assert len(av.frames) >= 2


def test_mascot_animator_tween_blink_bob_and_reduced_motion():
    animator = MascotAnimator(rng=random.Random(123))
    animator.set_state("healing")
    assert animator._prev_grid is not None
    # Advance through dissolve tween (~165ms)
    changed = False
    for _ in range(5):
        changed = animator.advance(60.0) or changed
    assert changed
    assert animator._prev_grid is None

    # Reduced motion never mutates frame or blinks
    static_anim = MascotAnimator(reduced_motion=True)
    static_anim.set_state("evolving")
    assert static_anim._prev_grid is None
    assert static_anim.advance(500.0) is False


def test_dissolve_grids_progression():
    a = ["AAAA", "AAAA"]
    b = ["BBBB", "BBBB"]
    mid = dissolve_grids(a, b, step=1, total_steps=3)
    end = dissolve_grids(a, b, step=3, total_steps=3)
    assert any("A" in r and "B" in r for r in mid)
    assert end == b


def test_theme_cycling_and_zero_hex_literals_outside_theme_py():
    seen = []
    cur = "armory"
    for _ in range(len(THEME_ORDER)):
        seen.append(cur)
        assert get_theme(cur).name == cur
        cur = next_theme_name(cur)
    assert seen == THEME_ORDER
    assert cur == "armory"
    assert detect_color_mode(force_ascii=True) == "ascii"

    hex_re = re.compile(r"#[0-9a-fA-F]{6}\b")
    for py_file in (ROOT / "src" / "ui").rglob("*.py"):
        if py_file.name == "theme.py":
            continue
        content = py_file.read_text(encoding="utf-8")
        assert not hex_re.search(content), f"Found hex literal outside theme.py in {py_file}"


def test_preview_cli_once():
    assert preview_main(["--once", "--state", "evolving"]) == 0
    assert preview_main(["--once", "--ascii"]) == 0
