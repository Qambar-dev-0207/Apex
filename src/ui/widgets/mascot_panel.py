"""
MascotDock (`MascotPanel`) for APEX Armory HUD v2:
- FULL (16x8) presence in >=140 cols, MINI (8x4) compact presence in 100-139 cols
- Time-based monotonic breathing (3s), 3-7s blink (2x2 amber eyes -> 1px line),
  antenna blink, 1px eye shift toward active panel, 4-LED voice equalizer when streaming
- Sleep transition after 60s idle
"""

from __future__ import annotations

import time
from typing import Optional

from rich.align import Align
from rich.console import Group
from rich.text import Text
from textual.widgets import Static

from src.ui.events import (
    AgentStateChanged,
    ErrorEvent,
    EventBus,
    EvolveProposal,
    RecoveredEvent,
    TaskGraphUpdated,
    TokenStream,
    ToolCallRequested,
)
from src.ui.pixel.engine import MascotAnimator, SpriteLibrary
from src.ui.theme import get_theme


class MascotPanel(Static):
    """Focusable Armory HUD mascot dock supporting FULL and MINI presences."""

    can_focus = True

    def __init__(
        self,
        bus: EventBus,
        *,
        sprite_library: Optional[SpriteLibrary] = None,
        theme_name: str = "armory",
        color_mode: str = "truecolor",
        reduced_motion: bool = False,
        sleep_after_sec: float = 60.0,
    ) -> None:
        super().__init__(id="mascot-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.color_mode = color_mode
        self.reduced_motion = reduced_motion
        self.sleep_after_sec = sleep_after_sec
        self.mini_mode: bool = False
        self.animator = MascotAnimator(
            library=sprite_library or SpriteLibrary(),
            reduced_motion=reduced_motion,
        )
        self.status_message: str = "standing by"
        self.mood: str = "calm"
        self._last_activity_ts: float = time.monotonic()
        self._paused: bool = False
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [
            self.bus.subscribe(AgentStateChanged, self._on_agent_state),
            self.bus.subscribe(TokenStream, self._on_token),
            self.bus.subscribe(ErrorEvent, self._on_error),
            self.bus.subscribe(RecoveredEvent, self._on_recovered),
            self.bus.subscribe(EvolveProposal, self._on_evolve),
            self.bus.subscribe(ToolCallRequested, self._on_tool_req),
            self.bus.subscribe(TaskGraphUpdated, self._on_task_update),
        ]
        self.render_mascot(force=True)

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def touch_activity(self) -> None:
        self._last_activity_ts = time.monotonic()

    def set_mini_mode(self, mini: bool) -> None:
        if mini != self.mini_mode:
            self.mini_mode = mini
            self._dirty = True
            self.render_mascot(force=True)

    def set_focus_direction(self, look_dir: str) -> None:
        if self.animator.set_focus_direction(look_dir):
            self._dirty = True
            self.render_mascot()

    def _on_agent_state(self, ev: AgentStateChanged) -> None:
        self.touch_activity()
        hard_cut = ev.state.lower() == "alert"
        state_changed = self.animator.set_state(ev.state, hard_cut=hard_cut)
        msg_changed = (ev.message != self.status_message) or (ev.mood != self.mood)
        if ev.message:
            self.status_message = ev.message
        if ev.mood:
            self.mood = ev.mood
        if ev.state.lower() not in ("coding", "writing", "thinking"):
            self.animator.streaming_voice = False
        if state_changed or msg_changed:
            self._dirty = True
            self.render_mascot()

    def _on_token(self, ev: TokenStream) -> None:
        self.touch_activity()
        want_eq = not ev.done
        if want_eq != self.animator.streaming_voice:
            self.animator.streaming_voice = want_eq
            self._dirty = True
            self.render_mascot()

    def _on_error(self, ev: ErrorEvent) -> None:
        self.touch_activity()
        self.animator.streaming_voice = False
        self.animator.set_state("alert", hard_cut=True)
        self.mood = "alert"
        self.status_message = f"{ev.source_component}: {ev.message[:18]}"
        self._dirty = True
        self.render_mascot()

    def _on_recovered(self, ev: RecoveredEvent) -> None:
        self.touch_activity()
        self.animator.set_state("healing")
        self.mood = "recovering"
        self.status_message = f"retry {ev.attempt}/{ev.max_attempts} ok"
        self._dirty = True
        self.render_mascot()

    def _on_evolve(self, ev: EvolveProposal) -> None:
        self.touch_activity()
        if ev.action == "queued":
            self.animator.set_state("evolving")
            self.mood = "mutating"
            self.status_message = ev.title[:18] or "evolve diff"
            self._dirty = True
            self.render_mascot()

    def _on_tool_req(self, ev: ToolCallRequested) -> None:
        self.touch_activity()
        self.animator.set_state("alert" if ev.risk_level == "high" else "focused")
        self.status_message = f"confirm {ev.tool}"
        self._dirty = True
        self.render_mascot()

    def _on_task_update(self, _ev: TaskGraphUpdated) -> None:
        self.touch_activity()

    def set_paused(self, paused: bool) -> None:
        self._paused = paused

    def set_reduced_motion(self, reduced: bool) -> None:
        self.reduced_motion = reduced
        self.animator.reduced_motion = reduced
        self._dirty = True
        self.render_mascot(force=True)

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._dirty = True
        self.render_mascot(force=True)

    def tick_animation(self, dt_ms: float) -> bool:
        if self._paused:
            return False

        if (
            self.animator.state != "sleeping"
            and (time.monotonic() - self._last_activity_ts) > self.sleep_after_sec
        ):
            self.animator.set_state("sleeping")
            self.animator.streaming_voice = False
            self.mood = "dormant"
            self.status_message = "idle >60s"
            self._dirty = True

        if self.animator.advance(dt_ms):
            self._dirty = True

        if self._dirty:
            self.render_mascot()
            return True
        return False

    def render_mascot(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        sprite = self.animator.render(
            color_mode=self.color_mode,
            theme_name=self.theme_name,
            mini=self.mini_mode,
        )
        hdr = Text(no_wrap=True)
        hdr.append("MASCOT ", style=t.muted)
        st_col = t.danger if self.animator.state == "alert" else (t.success if self.animator.state == "healing" else t.primary)
        hdr.append(self.animator.state.upper(), style=f"bold {st_col}")

        st_line = Text(no_wrap=True)
        st_line.append("state: ", style=t.muted)
        st_line.append(self.animator.state, style=t.text_secondary)
        sub_line = Text(self.status_message[:18], style=t.muted, no_wrap=True)

        self.update(Group(hdr, Align.center(sprite), st_line, sub_line))
