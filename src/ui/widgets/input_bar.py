"""
Composer (`InputBar`) + 2-row `8x4` px Walker Track + 1-row Footer for APEX v2.1:
- 2-row Walker Track directly above composer rendering the `8x4` (8x2 cells) sprite
  standing on the composer's top border. Hidden when slash popup open or width < 100.
  ZERO "walker" text label.
- Mode chip: dim/outlined for DEFAULT, filled cyan for GENIUS/AUTONOMOUS (`Shift+Tab`).
- Border on composer ONLY when focused.
- Footer: max 4 context-sensitive hints left + right-aligned `anim <TIER>` in L3 muted.
"""

from __future__ import annotations

import time
from typing import List, Optional, Tuple

from rich.table import Table
from rich.text import Text
from textual.binding import Binding
from textual.containers import Horizontal, Vertical
from textual.events import Key
from textual.widgets import Input, OptionList, Static

from src.ui.events import AgentStateChanged, EventBus, InputSubmitted
from src.ui.glyphs import DOT_BULLET, PROMPT_ARROW, RETURN_KEY, g
from src.ui.pixel.engine import SpriteLibrary, render_grid
from src.ui.theme import get_theme

MODES: Tuple[str, ...] = ("default", "genius", "autonomous")

SLASH_COMMANDS: List[Tuple[str, str]] = [
    ("/analyze", "CodeCompass AST dependency map"),
    ("/web", "Web research across engines"),
    ("/genius", "Deep reasoning with critique"),
    ("/project", "Switch or create workspace"),
    ("/compass", "Build AST CodeCompass index"),
    ("/swarm", "Dispatch specialist agent swarm"),
    ("/evolve", "SelfEvolver scan and proposals"),
    ("/mcp", "MCP server tools and health"),
    ("/clear", "Clear center conversation"),
    ("/theme", "Cycle color palette"),
    ("/anim", "Cycle governor tier"),
    ("/help", "Keybinding reference"),
    ("/quit", "Exit to normal buffer transcript"),
]


class InputBar(Vertical):
    """Docked bottom Composer with 2-row Walker Track and quiet footer."""

    BINDINGS = [
        Binding("shift+tab", "cycle_mode", "Cycle Mode", priority=True, show=False),
    ]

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
    #mode-chip {
        width: auto;
        min-width: 9;
    }
    #prompt-glyph {
        width: 2;
    }
    #hud-input {
        width: 1fr;
        border: none;
        padding: 0;
        height: 1;
        background: transparent;
    }
    #ghost-hint {
        width: auto;
        max-width: 22;
    }
    #hud-footer-row {
        height: 1;
        width: 1fr;
    }
    """

    def __init__(
        self,
        bus: EventBus,
        *,
        sprite_library: Optional[SpriteLibrary] = None,
        theme_name: str = "armory",
        color_mode: str = "truecolor",
        ascii_mode: bool = False,
        governor_tier: str = "HIGH",
        debug_enabled: bool = False,
    ) -> None:
        super().__init__(id="input-bar")
        self.bus = bus
        self.sprites = sprite_library or SpriteLibrary()
        self.theme_name = theme_name
        self.color_mode = color_mode
        self.ascii_mode = ascii_mode
        self.governor_tier = governor_tier
        self.debug_enabled = debug_enabled
        self.debug_count: int = 0
        self.mode_idx: int = 0
        self.history: List[str] = []
        self._hist_idx: int = -1
        self._matching_cmds: List[Tuple[str, str]] = []
        self._popup_target_rows: int = 0
        self._popup_open_since: float = 0.0
        self._layout_width: int = 150
        self._in_hero: bool = True
        self._walker_busy: bool = False
        self._walker_frame: int = 0
        self._walker_col: int = 44
        self._last_activity_ts: float = time.monotonic()
        self._unsubs = []

    @property
    def current_mode(self) -> str:
        return MODES[self.mode_idx % len(MODES)]

    def compose(self):
        yield OptionList(id="input-suggestions")
        yield Static("", id="walker-track")
        with Vertical(id="composer-box"):
            with Horizontal(id="input-row"):
                yield Static("", id="mode-chip")
                yield Static(f"{g(PROMPT_ARROW, self.ascii_mode)} ", id="prompt-glyph")
                yield Input(
                    placeholder="Ask APEX or type / for commands",
                    id="hud-input",
                )
                yield Static("", id="ghost-hint")
        yield Static("", id="hud-footer-row")

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(AgentStateChanged, self._on_agent_state)]
        self.refresh_chrome()
        self.refresh_walker()
        self.refresh_footer()

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def _on_agent_state(self, ev: AgentStateChanged) -> None:
        self._last_activity_ts = time.monotonic()
        busy = ev.state.lower() in ("thinking", "coding", "building", "analyzing", "deploying", "evolving", "healing")
        if busy != self._walker_busy:
            self._walker_busy = busy
            self.refresh_walker()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self.refresh_chrome()
        self.refresh_walker()
        self.refresh_footer()

    def set_width(self, width: int) -> None:
        if width != self._layout_width:
            self._layout_width = width
            self.refresh_walker()

    def set_hero_mode(self, in_hero: bool) -> None:
        if in_hero != self._in_hero:
            self._in_hero = in_hero
            self.refresh_walker()

    def set_governor_tier(self, tier: str) -> None:
        if tier != self.governor_tier:
            self.governor_tier = tier
            self.refresh_footer()

    def set_debug_count(self, count: int) -> None:
        if count != self.debug_count:
            self.debug_count = count
            self.refresh_footer()

    def action_cycle_mode(self) -> None:
        self.mode_idx = (self.mode_idx + 1) % len(MODES)
        self.refresh_chrome()
        self.refresh_footer()

    def refresh_chrome(self) -> None:
        t = get_theme(self.theme_name)
        mode = self.current_mode
        chip = Text(no_wrap=True)
        if mode == "default":
            chip.append(f" {mode} ", style=t.muted)
        else:
            chip.append(f" {mode} ", style=f"bold {t.bg} on {t.primary}")
        chip.append(" ")
        self.query_one("#mode-chip", Static).update(chip)
        self.query_one("#prompt-glyph", Static).update(
            Text(f"{g(PROMPT_ARROW, self.ascii_mode)} ", style=f"bold {t.primary}")
        )

    def refresh_walker(self) -> None:
        track = self.query_one("#walker-track", Static)
        sug_open = self.query_one("#input-suggestions", OptionList).has_class("open")
        # Show 2-row 8x4 sprite in WORK when width >= 100 and slash popup closed
        if self._in_hero or sug_open or self._layout_width < 100:
            track.styles.display = "none"
            return

        track.styles.display = "block"
        anim = self.sprites.get_walker()
        if (time.monotonic() - self._last_activity_ts) > 60.0:
            f_idx = min(3, len(anim.frames) - 1)
        elif self._walker_busy and self.governor_tier != "OFF":
            f_idx = self._walker_frame % min(3, len(anim.frames))
        else:
            f_idx = 0

        sprite = render_grid(
            anim.frames[f_idx].grid,
            color_mode=self.color_mode,
            theme_name=self.theme_name,
            ascii_fallback=anim.ascii_fallback,
        )
        pad_cols = max(2, min(max(4, self._layout_width - 14), self._walker_col))
        padded = Text()
        for r_idx, line in enumerate(sprite.split("\n")):
            padded.append(" " * pad_cols)
            padded.append_text(line)
            if r_idx == 0:
                padded.append("\n")
        track.update(padded)

    def refresh_footer(self) -> None:
        t = get_theme(self.theme_name)
        dot = g(DOT_BULLET, self.ascii_mode)
        ret = g(RETURN_KEY, self.ascii_mode)
        sug_open = self.query_one("#input-suggestions", OptionList).has_class("open")

        tbl = Table.grid(expand=True)
        tbl.add_column(ratio=1, no_wrap=True)
        tbl.add_column(justify="right", width=16, no_wrap=True)

        left = Text(no_wrap=True, overflow="ellipsis")
        if sug_open:
            left.append(f"↑↓ pick {dot} {ret} fill {dot} Esc close", style=t.muted)
        else:
            left.append(f"{ret} send {dot} / commands {dot} ^P palette", style=t.muted)
            if self.debug_enabled or self.debug_count > 0:
                left.append(f" {dot} F12 dbg({self.debug_count})", style=t.muted)

        right = Text(f"anim {self.governor_tier}", style=t.muted, justify="right", no_wrap=True)
        tbl.add_row(left, right)
        self.query_one("#hud-footer-row", Static).update(tbl)

    def tick_motion(self, now_ts: Optional[float] = None) -> None:
        ts = time.monotonic() if now_ts is None else now_ts
        sug = self.query_one("#input-suggestions", OptionList)
        if sug.has_class("open") and self._popup_target_rows > 0:
            progress = min(1.0, (ts - self._popup_open_since) / 0.14)
            cur_h = max(1, int(round(self._popup_target_rows * progress)))
            if sug.styles.max_height is None or int(sug.styles.max_height.value) != cur_h:
                sug.styles.max_height = cur_h

        if self._walker_busy and self.governor_tier != "OFF" and not self._in_hero:
            self._walker_frame += 1
            max_c = max(12, self._layout_width - 14)
            self._walker_col = (self._walker_col + 1) % max_c
            self.refresh_walker()

    def focus_input(self) -> None:
        self.query_one("#hud-input", Input).focus()

    def _fuzzy_score(self, query: str, candidate: str) -> Optional[int]:
        if candidate.startswith(query):
            return 0
        if query in candidate:
            return 10
        qi = 0
        for ch in candidate:
            if qi < len(query) and ch == query[qi]:
                qi += 1
        return 30 if qi == len(query) else None

    def on_input_changed(self, event: Input.Changed) -> None:
        if event.input.id != "hud-input":
            return
        t = get_theme(self.theme_name)
        val = event.value.lstrip()
        sug = self.query_one("#input-suggestions", OptionList)
        ghost = self.query_one("#ghost-hint", Static)

        if val.startswith("/") and " " not in val:
            q = val.lower()
            scored = []
            for cmd, desc in SLASH_COMMANDS:
                sc = self._fuzzy_score(q, cmd)
                if sc is not None:
                    scored.append((sc, cmd, desc))
            scored.sort(key=lambda x: (x[0], x[1]))
            matches = [(cmd, desc) for _, cmd, desc in scored[:6]]
            if matches:
                self._matching_cmds = matches
                sug.clear_options()
                for cmd, desc in matches:
                    sug.add_option(f"{cmd:<11}  {desc}")
                self._popup_target_rows = min(6, len(matches))
                if not sug.has_class("open"):
                    self._popup_open_since = time.monotonic()
                    sug.styles.max_height = 2
                    sug.add_class("open")
                top_cmd = matches[0][0]
                rem = top_cmd[len(q) :] if top_cmd.startswith(q) else ""
                ghost.update(Text(rem, style=t.muted))
                self.refresh_walker()
                self.refresh_footer()
                return

        self._matching_cmds = []
        sug.remove_class("open")
        ghost.update("")
        self.refresh_walker()
        self.refresh_footer()

    async def on_input_submitted(self, event: Input.Submitted) -> None:
        if event.input.id != "hud-input":
            return
        text = event.value.strip()
        self.query_one("#input-suggestions", OptionList).remove_class("open")
        self.query_one("#ghost-hint", Static).update("")
        self._matching_cmds = []
        if not text:
            return
        self.history.append(text)
        self._hist_idx = -1
        event.input.value = ""
        self.refresh_walker()
        self.refresh_footer()
        await self.bus.publish(InputSubmitted(text=text, source="tui", layer_id="L1"))

    def on_option_list_option_selected(self, event: OptionList.OptionSelected) -> None:
        if event.option_list.id != "input-suggestions":
            return
        idx = event.option_index
        if 0 <= idx < len(self._matching_cmds):
            inp = self.query_one("#hud-input", Input)
            inp.value = self._matching_cmds[idx][0] + " "
            inp.cursor_position = len(inp.value)
            self.query_one("#input-suggestions", OptionList).remove_class("open")
            self.query_one("#ghost-hint", Static).update("")
            inp.focus()
            self.refresh_walker()
            self.refresh_footer()

    def on_key(self, event: Key) -> None:
        inp = self.query_one("#hud-input", Input)
        if not inp.has_focus:
            return
        if event.key == "tab" and self._matching_cmds:
            inp.value = self._matching_cmds[0][0] + " "
            inp.cursor_position = len(inp.value)
            self.query_one("#input-suggestions", OptionList).remove_class("open")
            self.query_one("#ghost-hint", Static).update("")
            self.refresh_walker()
            event.prevent_default()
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
            self.query_one("#ghost-hint", Static).update("")
            self.refresh_walker()
            self.refresh_footer()
