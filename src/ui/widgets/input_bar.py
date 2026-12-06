"""
Composer (`InputBar`) & Single Live Footer for APEX Armory HUD v2:
- Rounded composer card with half-block mode chip (DEFAULT / GENIUS / AUTONOMOUS, Shift+Tab cycles)
- Ghost-text slash completion hint
- Fuzzy slash-command popup anchored ABOVE composer (with 3-frame monotonic expand)
- Cyan submit border flash (300ms)
- Single live footer row: context-sensitive hints, governor tier (`F3 anim:HIGH`),
  optional `F12 dbg(N)` when debug mode active, and animated `WALKER` presence.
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
from src.ui.glyphs import (
    ARROW_RIGHT,
    DOT_BULLET,
    PILL_LEFT,
    PILL_RIGHT,
    PROMPT_ARROW,
    RETURN_KEY,
    SHADE_DARK,
    SHADE_LIGHT,
    SHADE_MED,
    g,
)
from src.ui.theme import blend_hex, get_theme

MODES: Tuple[str, ...] = ("DEFAULT", "GENIUS", "AUTONOMOUS")

SLASH_COMMANDS: List[Tuple[str, str]] = [
    ("/analyze", "Deep codebase AST + dependency analysis via CodeCompass"),
    ("/status", "Inspect orchestrator layers, memory, and spend"),
    ("/genius", "Switch to deep reasoning + dual verification"),
    ("/economy", "Enable low-cost fast routing mode"),
    ("/default", "Restore balanced default routing"),
    ("/swarm", "Dispatch parallel researcher / file / coder swarm"),
    ("/compass", "Build or query AST CodeCompass symbol index"),
    ("/evolve", "Run SelfEvolver scan and inspect diffs"),
    ("/mcp", "Inspect connected MCP servers and latencies"),
    ("/clear", "Clear conversation and tool output panes"),
    ("/theme", "Cycle color themes (F2)"),
    ("/anim", "Cycle Animation Governor tier (F3)"),
    ("/sim", "Replay offline simulator scenario"),
    ("/help", "Open keybinding reference (F1)"),
    ("/quit", "Exit HUD & print transcript to normal buffer"),
]


class InputBar(Vertical):
    """Docked bottom Mission Control composer + single live status footer."""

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
        margin-bottom: 0;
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
        min-width: 11;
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
        theme_name: str = "armory",
        ascii_mode: bool = False,
        governor_tier: str = "HIGH",
        debug_enabled: bool = False,
    ) -> None:
        super().__init__(id="input-bar")
        self.bus = bus
        self.theme_name = theme_name
        self.ascii_mode = ascii_mode
        self.governor_tier = governor_tier
        self.debug_enabled = debug_enabled
        self.debug_count: int = 0
        self.mode_idx: int = 0
        self.history: List[str] = []
        self._hist_idx: int = -1
        self._matching_cmds: List[Tuple[str, str]] = []
        self._flash_until: float = 0.0
        self._popup_target_rows: int = 0
        self._popup_open_since: float = 0.0
        self._walker_frame: int = 0
        self._walker_busy: bool = False
        self._last_activity_ts: float = time.monotonic()
        self._unsubs = []

    @property
    def current_mode(self) -> str:
        return MODES[self.mode_idx % len(MODES)]

    def compose(self):
        # Slash popup anchored cleanly ABOVE composer box
        yield OptionList(id="input-suggestions")
        with Vertical(id="composer-box"):
            with Horizontal(id="input-row"):
                yield Static("", id="mode-chip")
                yield Static(f"{g(PROMPT_ARROW, self.ascii_mode)} ", id="prompt-glyph")
                yield Input(
                    placeholder="Ask APEX or type / for commands...",
                    id="hud-input",
                )
                yield Static("", id="ghost-hint")
        yield Static("", id="hud-footer-row")

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(AgentStateChanged, self._on_agent_state)]
        self.refresh_chrome()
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
            self.refresh_footer()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self.refresh_chrome()
        self.refresh_footer()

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
        accent = t.secondary if mode == "GENIUS" else (t.accent if mode == "AUTONOMOUS" else t.primary)
        bg_pill = blend_hex(accent, t.panel_alt, 0.22)

        chip = Text(no_wrap=True)
        chip.append(g(PILL_LEFT, self.ascii_mode), style=bg_pill)
        chip.append(mode, style=f"bold {accent} on {bg_pill}")
        chip.append(g(PILL_RIGHT, self.ascii_mode) + " ", style=bg_pill)
        self.query_one("#mode-chip", Static).update(chip)
        self.query_one("#prompt-glyph", Static).update(
            Text(f"{g(PROMPT_ARROW, self.ascii_mode)} ", style=f"bold {t.primary}")
        )

    def refresh_footer(self) -> None:
        t = get_theme(self.theme_name)
        dot = g(DOT_BULLET, self.ascii_mode)
        ret = g(RETURN_KEY, self.ascii_mode)
        sug_open = self.query_one("#input-suggestions", OptionList).has_class("open")

        tbl = Table.grid(expand=True)
        tbl.add_column(ratio=1, no_wrap=True)
        tbl.add_column(justify="right", width=18, no_wrap=True)

        left = Text(no_wrap=True, overflow="ellipsis")
        if sug_open:
            left.append("↑↓ select ", style=t.text_secondary)
            left.append(f"{ret} fill ", style=t.text_secondary)
            left.append("Esc close", style=t.muted)
        else:
            left.append(f"{ret} send ", style=t.text_secondary)
            left.append(f"{dot} / cmds ", style=t.muted)
            left.append(f"{dot} ⇧Tab {self.current_mode} ", style=t.muted)
            left.append(f"{dot} ^P palette ", style=t.muted)
            left.append(f"{dot} F3 anim:{self.governor_tier}", style=t.primary if self.governor_tier == "ULTRA" else t.muted)
            if self.debug_enabled or self.debug_count > 0:
                left.append(f" {dot} F12 dbg({self.debug_count})", style=t.accent)

        # WALKER presence on bottom right (walks when busy, sits calm, sleeps >60s)
        idle_s = time.monotonic() - self._last_activity_ts
        trail = "".join(
            g(ch, self.ascii_mode) for ch in (SHADE_LIGHT, SHADE_MED, SHADE_DARK)
        )
        arr = g(ARROW_RIGHT, self.ascii_mode)
        walker = Text(justify="right", no_wrap=True)
        if idle_s > 60.0:
            walker.append(f"{trail} {arr} sleeper z", style=t.muted)
        elif self._walker_busy:
            steps = ("walker ", " walker", "walker.", ".walker")
            walker.append(f"{trail} {arr} ", style=t.primary)
            walker.append(steps[self._walker_frame % len(steps)], style=t.accent)
        else:
            walker.append(f"{trail} {arr} walker", style=t.text_secondary)

        tbl.add_row(left, walker)
        self.query_one("#hud-footer-row", Static).update(tbl)

    def tick_motion(self, now_ts: Optional[float] = None) -> None:
        ts = time.monotonic() if now_ts is None else now_ts
        # Clear 300ms cyan submit border flash
        box = self.query_one("#composer-box", Vertical)
        if self._flash_until > 0 and ts >= self._flash_until:
            self._flash_until = 0.0
            box.remove_class("flash-submit")

        # 3-frame popup expand height transition
        sug = self.query_one("#input-suggestions", OptionList)
        if sug.has_class("open") and self._popup_target_rows > 0:
            progress = min(1.0, (ts - self._popup_open_since) / 0.14)
            cur_h = max(1, int(round(self._popup_target_rows * progress)))
            if sug.styles.max_height is None or int(sug.styles.max_height.value) != cur_h:
                sug.styles.max_height = cur_h

        # Advance walker when busy
        if self._walker_busy and self.governor_tier != "OFF":
            self._walker_frame += 1
            self.refresh_footer()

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
                self.refresh_footer()
                return

        self._matching_cmds = []
        sug.remove_class("open")
        ghost.update("")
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

        # Flash composer border cyan for 300ms
        self._flash_until = time.monotonic() + 0.30
        self.query_one("#composer-box", Vertical).add_class("flash-submit")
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
            self.refresh_footer()
