"""
Bottom InputBar with slash-command autocomplete, command history, and live clock.
"""

from __future__ import annotations

import datetime
from typing import List, Optional, Tuple

from rich.text import Text
from textual.containers import Horizontal, Vertical
from textual.events import Key
from textual.widgets import Input, OptionList, Static

from src.ui.events import EventBus, InputSubmitted
from src.ui.theme import get_theme

SLASH_COMMANDS: List[Tuple[str, str]] = [
    ("/status", "Inspect orchestrator, memory, and spend status"),
    ("/genius", "Switch to deep reasoning + dual verification mode"),
    ("/economy", "Enable low-cost fast routing mode"),
    ("/default", "Restore balanced default routing mode"),
    ("/swarm", "Dispatch parallel researcher/file/coder swarm"),
    ("/compass", "Index or query CodeCompass AST symbols"),
    ("/evolve", "Run SelfEvolver scan and inspect proposals"),
    ("/mcp", "Check MCP server tools and heartbeats"),
    ("/clear", "Clear reasoning and tool output logs"),
    ("/theme", "Cycle HUD palette theme (armory/high-contrast/colorblind-safe/obsidian)"),
    ("/anim", "Toggle reduced motion (--no-anim)"),
    ("/sim", "Replay offline simulator showcase"),
    ("/help", "Open keybinding & HUD help overlay"),
    ("/quit", "Exit APEX Armory HUD"),
]


class InputBar(Vertical):
    """Docked bottom prompt input with slash-command autocomplete and HUD clock."""

    DEFAULT_CSS = """
    InputBar {
        height: auto;
    }
    #input-suggestions {
        height: auto;
        max-height: 6;
        display: none;
    }
    #input-suggestions.open {
        display: block;
    }
    #input-row {
        height: 1;
        width: 1fr;
    }
    #prompt-glyph {
        width: 3;
    }
    #hud-input {
        width: 1fr;
        border: none;
        padding: 0;
        height: 1;
        background: transparent;
    }
    #hud-clock {
        width: 12;
        text-align: right;
    }
    #input-hints {
        height: 1;
    }
    """

    def __init__(
        self,
        bus: EventBus,
        *,
        theme_name: str = "armory",
        ascii_mode: bool = False,
    ) -> None:
        super().__init__(id="input-bar")
        self.bus = bus
        self.theme_name = theme_name
        self.ascii_mode = ascii_mode
        self.history: List[str] = []
        self._hist_idx: int = -1
        self._matching_cmds: List[str] = []
        self._last_clock_str: str = ""

    def compose(self):
        yield OptionList(id="input-suggestions")
        with Horizontal(id="input-row"):
            prompt = ">" if self.ascii_mode else "❯"
            yield Static(prompt, id="prompt-glyph")
            yield Input(
                placeholder="Ask APEX or type / for commands (Ctrl+P palette)...",
                id="hud-input",
            )
            yield Static("", id="hud-clock")
        yield Static("", id="input-hints")

    def on_mount(self) -> None:
        self.refresh_chrome()
        self.refresh_clock()

    def refresh_chrome(self) -> None:
        t = get_theme(self.theme_name)
        glyph = self.query_one("#prompt-glyph", Static)
        prompt = "> " if self.ascii_mode else "❯ "
        glyph.update(Text(prompt, style=f"bold {t.primary}"))
        hints = self.query_one("#input-hints", Static)
        hint_text = Text()
        hint_text.append("Enter", style=f"bold {t.primary}")
        hint_text.append(" send  ", style=t.muted)
        hint_text.append("Tab", style=f"bold {t.primary}")
        hint_text.append(" focus  ", style=t.muted)
        hint_text.append("z", style=f"bold {t.primary}")
        hint_text.append(" zoom  ", style=t.muted)
        hint_text.append("Ctrl+P", style=f"bold {t.primary}")
        hint_text.append(" palette  ", style=t.muted)
        hint_text.append("F1", style=f"bold {t.primary}")
        hint_text.append(" help  ", style=t.muted)
        hint_text.append("Ctrl+C x2", style=f"bold {t.accent}")
        hint_text.append(" quit", style=t.muted)
        hints.update(hint_text)

    def refresh_clock(self) -> None:
        now = datetime.datetime.now().strftime("%H:%M:%S")
        if now == self._last_clock_str:
            return
        self._last_clock_str = now
        t = get_theme(self.theme_name)
        self.query_one("#hud-clock", Static).update(Text(now, style=t.muted))

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._last_clock_str = ""
        self.refresh_chrome()
        self.refresh_clock()

    def focus_input(self) -> None:
        self.query_one("#hud-input", Input).focus()

    def on_input_changed(self, event: Input.Changed) -> None:
        val = event.value.lstrip()
        sug = self.query_one("#input-suggestions", OptionList)
        if val.startswith("/") and " " not in val:
            matches = [(cmd, desc) for cmd, desc in SLASH_COMMANDS if cmd.startswith(val.lower())]
            if matches:
                self._matching_cmds = [m[0] for m in matches]
                sug.clear_options()
                for cmd, desc in matches[:6]:
                    sug.add_option(f"{cmd:<10}  {desc}")
                sug.add_class("open")
                return
        self._matching_cmds = []
        sug.remove_class("open")

    async def on_input_submitted(self, event: Input.Submitted) -> None:
        text = event.value.strip()
        sug = self.query_one("#input-suggestions", OptionList)
        sug.remove_class("open")
        self._matching_cmds = []
        if not text:
            return
        self.history.append(text)
        self._hist_idx = -1
        event.input.value = ""
        await self.bus.publish(InputSubmitted(text=text, source="tui"))

    def on_option_list_option_selected(self, event: OptionList.OptionSelected) -> None:
        idx = event.option_index
        if 0 <= idx < len(self._matching_cmds):
            inp = self.query_one("#hud-input", Input)
            inp.value = self._matching_cmds[idx] + " "
            inp.cursor_position = len(inp.value)
            self.query_one("#input-suggestions", OptionList).remove_class("open")
            inp.focus()

    def on_key(self, event: Key) -> None:
        inp = self.query_one("#hud-input", Input)
        if not inp.has_focus:
            return
        if event.key == "up" and self.history:
            if self._hist_idx == -1:
                self._hist_idx = len(self.history) - 1
            elif self._hist_idx > 0:
                self._hist_idx -= 1
            inp.value = self.history[self._hist_idx]
            inp.cursor_position = len(inp.value)
            event.prevent_default()
        elif event.key == "down" and self.history and self._hist_idx != -1:
            if self._hist_idx < len(self.history) - 1:
                self._hist_idx += 1
                inp.value = self.history[self._hist_idx]
            else:
                self._hist_idx = -1
                inp.value = ""
            inp.cursor_position = len(inp.value)
            event.prevent_default()
        elif event.key == "escape":
            self.query_one("#input-suggestions", OptionList).remove_class("open")
