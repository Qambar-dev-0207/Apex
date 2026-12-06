"""
Ctrl+P CommandPalette modal and F1 HelpModal for APEX Armory HUD.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional, Tuple

from rich.table import Table
from rich.text import Text
from textual.binding import Binding
from textual.containers import Vertical
from textual.screen import ModalScreen
from textual.widgets import Input, OptionList, Static

from src.ui.theme import get_theme
from src.ui.widgets.input_bar import SLASH_COMMANDS


@dataclass(frozen=True)
class PaletteEntry:
    action_id: str
    label: str
    description: str


PALETTE_ACTIONS: List[PaletteEntry] = [
    PaletteEntry("theme_cycle", "Theme: Cycle Palette", "Switch armory / high-contrast / colorblind-safe / obsidian (F2)"),
    PaletteEntry("toggle_anim", "Motion: Toggle Reduced Motion", "Pause/resume mascot & stream animations (F3)"),
    PaletteEntry("clear_logs", "View: Clear Reasoning & Tool Logs", "Clear conversation and sandbox panes (Ctrl+L)"),
    PaletteEntry("replay_sim", "Demo: Replay Simulator Session", "Trigger offline simulated workflow showcase"),
    PaletteEntry("focus_mascot", "Focus: Mascot Panel", "Jump focus to Mascot & Status unit"),
    PaletteEntry("focus_dag", "Focus: Task DAG Panel", "Jump focus to Task DAG view"),
    PaletteEntry("focus_stream", "Focus: Reasoning Stream", "Jump focus to main reasoning stream"),
    PaletteEntry("focus_input", "Focus: Command Input", "Jump focus back to prompt input"),
] + [
    PaletteEntry(f"cmd:{cmd}", f"Command: {cmd}", desc) for cmd, desc in SLASH_COMMANDS
]


class CommandPalette(ModalScreen[Optional[str]]):
    """Modal fuzzy command & navigation palette triggered via Ctrl+P."""

    BINDINGS = [
        Binding("escape", "close_palette", "Close", show=False),
    ]

    def __init__(self, theme_name: str = "armory") -> None:
        super().__init__()
        self.theme_name = theme_name
        self._filtered: List[PaletteEntry] = list(PALETTE_ACTIONS)

    def compose(self):
        t = get_theme(self.theme_name)
        with Vertical(id="palette-card"):
            yield Static(Text("ARMORY COMMAND PALETTE  (Esc to close)", style=f"bold {t.primary}"))
            yield Input(placeholder="Filter commands, views, or themes...", id="palette-filter")
            yield OptionList(id="palette-list")

    def on_mount(self) -> None:
        self._populate("")
        self.query_one("#palette-filter", Input).focus()

    def _populate(self, query: str) -> None:
        q = query.strip().lower()
        self._filtered = [
            entry
            for entry in PALETTE_ACTIONS
            if not q or q in entry.label.lower() or q in entry.description.lower() or q in entry.action_id.lower()
        ]
        ol = self.query_one("#palette-list", OptionList)
        ol.clear_options()
        for entry in self._filtered[:12]:
            ol.add_option(f"{entry.label}  —  {entry.description}")

    def on_input_changed(self, event: Input.Changed) -> None:
        if event.input.id == "palette-filter":
            self._populate(event.value)

    def on_input_submitted(self, event: Input.Submitted) -> None:
        if event.input.id == "palette-filter" and self._filtered:
            self.dismiss(self._filtered[0].action_id)

    def on_option_list_option_selected(self, event: OptionList.OptionSelected) -> None:
        idx = event.option_index
        if 0 <= idx < len(self._filtered):
            self.dismiss(self._filtered[idx].action_id)

    def action_close_palette(self) -> None:
        self.dismiss(None)


class HelpModal(ModalScreen[None]):
    """F1 keybinding & HUD reference overlay."""

    BINDINGS = [
        Binding("escape", "dismiss_help", "Close"),
        Binding("f1", "dismiss_help", "Close"),
        Binding("enter", "dismiss_help", "Close"),
    ]

    def __init__(self, theme_name: str = "armory") -> None:
        super().__init__()
        self.theme_name = theme_name

    def compose(self):
        t = get_theme(self.theme_name)
        tbl = Table(title="APEX ARMORY HUD // KEYBINDINGS", expand=True)
        tbl.add_column("Key", style=f"bold {t.primary}", width=16)
        tbl.add_column("Action", style=t.text)
        rows: List[Tuple[str, str]] = [
            ("Tab / Shift+Tab", "Cycle focus across panels"),
            ("z or F11", "Maximize / restore focused panel"),
            ("c", "Collapse / expand focused panel"),
            ("Ctrl+P", "Open fuzzy Command Palette"),
            ("Ctrl+L", "Clear reasoning & tool logs"),
            ("F1", "Toggle this Help reference"),
            ("F2", "Cycle color themes (armory / high-contrast / colorblind-safe / obsidian)"),
            ("F3", "Toggle reduced-motion mode (--no-anim)"),
            ("1 / 2 / 3", "Switch tabs in narrow (<100 col) layout"),
            ("Ctrl+C (x2)", "Exit HUD (two presses within 2 seconds)"),
        ]
        for k, desc in rows:
            tbl.add_row(k, desc)

        with Vertical(id="help-card"):
            yield Static(tbl)
            yield Static(Text("\nPress Esc, Enter, or F1 to return to HUD.", style=t.muted))

    def action_dismiss_help(self) -> None:
        self.dismiss(None)
