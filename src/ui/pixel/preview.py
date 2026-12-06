"""
Interactive sprite-sheet previewer for APEX Armory HUD pixel assets.

Usage:
    python -m src.ui.pixel.preview
    python -m src.ui.pixel.preview --state healing --once
    python -m src.ui.pixel.preview --ascii --once
"""

from __future__ import annotations

import argparse
import time
from typing import Optional

from rich.console import Console, Group
from rich.live import Live
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

from src.ui.pixel.engine import MascotAnimator, SpriteLibrary, render_grid
from src.ui.theme import detect_color_mode


def build_preview_renderable(
    library: SpriteLibrary,
    frame_tick: int,
    *,
    color_mode: str,
    selected_state: Optional[str] = None,
) -> Group:
    logo = library.get_logo()
    logo_grid = logo.frames[frame_tick % len(logo.frames)].grid
    logo_art = render_grid(logo_grid, color_mode=color_mode, ascii_fallback=logo.ascii_fallback)

    states = [selected_state] if selected_state else library.available_mascot_states()
    grid_table = Table(show_header=False, box=None, padding=(0, 2), expand=False)
    cols = 1 if selected_state else 4
    for _ in range(cols):
        grid_table.add_column(justify="center")

    row_cells = []
    for state in states:
        anim = library.get_mascot(state)
        grid = anim.frames[frame_tick % len(anim.frames)].grid
        sprite = render_grid(grid, color_mode=color_mode, state=state, ascii_fallback=anim.ascii_fallback)
        cell = Panel(sprite, title=f"[cyan]{state}[/cyan]", border_style="bright_black", expand=False)
        row_cells.append(cell)
        if len(row_cells) == cols:
            grid_table.add_row(*row_cells)
            row_cells = []
    if row_cells:
        while len(row_cells) < cols:
            row_cells.append(Text(""))
        grid_table.add_row(*row_cells)

    icons_table = Table(title="HUD Icons (8x8)", show_header=False, box=None, padding=(0, 2), expand=False)
    icon_names = ["brain", "memory", "shield", "network", "wrench", "dna", "coin", "mcp"]
    for _ in range(4):
        icons_table.add_column(justify="center")
    for offset in (0, 4):
        icons_table.add_row(
            *[
                Panel(
                    render_grid(library.get_icon(n)[0], color_mode=color_mode, ascii_fallback=library.get_icon(n)[1]),
                    title=n,
                    border_style="bright_black",
                    expand=False,
                )
                for n in icon_names[offset : offset + 4]
            ]
        )

    swarm_table = Table(title="Swarm Avatars (8x8)", show_header=False, box=None, padding=(0, 2))
    roles = ["researcher", "file", "coder"]
    for _ in roles:
        swarm_table.add_column(justify="center")
    swarm_cells = []
    for role in roles:
        av = library.get_swarm_avatar(role)
        g = av.frames[frame_tick % len(av.frames)].grid
        swarm_cells.append(
            Panel(render_grid(g, color_mode=color_mode, ascii_fallback=av.ascii_fallback), title=role)
        )
    swarm_table.add_row(*swarm_cells)

    return Group(
        Panel(logo_art, title=f"APEX SPRITE PREVIEW [{color_mode}]", border_style="cyan"),
        grid_table,
        icons_table,
        swarm_table,
    )


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="APEX Armory HUD Pixel Sprite Previewer")
    parser.add_argument("--state", type=str, default=None, help="Preview a single mascot state")
    parser.add_argument("--ascii", action="store_true", help="Force ASCII fallback mode")
    parser.add_argument("--once", action="store_true", help="Render one frame and exit")
    parser.add_argument("--loops", type=int, default=6, help="Frames to animate before exiting (0 = infinite)")
    args = parser.parse_args(argv)

    mode = detect_color_mode(force_ascii=args.ascii)
    library = SpriteLibrary()
    console = Console()

    if args.once:
        console.print(build_preview_renderable(library, 0, color_mode=mode, selected_state=args.state))
        return 0

    tick = 0
    with Live(
        build_preview_renderable(library, tick, color_mode=mode, selected_state=args.state),
        console=console,
        refresh_per_second=4,
    ) as live:
        try:
            while args.loops == 0 or tick < args.loops:
                time.sleep(0.32)
                tick += 1
                live.update(build_preview_renderable(library, tick, color_mode=mode, selected_state=args.state))
        except KeyboardInterrupt:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
