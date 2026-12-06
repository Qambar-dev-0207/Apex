"""
MascotDock (`MascotPanel`) for APEX Armory HUD v2.1:
- NO header, NO "MASCOT" label, NO border unless focused
- Ground shadow directly below sprite, 1 blank row, ONE factual status line (verb · elapsed/object)
- One-shot `connected` signal that returns smoothly to `focus`
- Supports FULL (16x8) and MINI (8x4) presences.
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
from src.ui.glyphs import DOT_BULLET, SHADOW_LINE, g
from src.ui.pixel.engine import MascotAnimator, SpriteLibrary
from src.ui.theme import get_theme


class MascotPanel(Static):
    """Left-rail robot sprite dock without header or slop labels."""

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
        self.ascii_mode = color_mode == "ascii"
        self.reduced_motion = reduced_motion
        self.sleep_after_sec = sleep_after_sec
        self.mini_mode: bool = False
        self.animator = MascotAnimator(
            library=sprite_library or SpriteLibrary(),
            reduced_motion=reduced_motion,
        )
        self.status_object: str = "ready"
        self._state_since: float = time.monotonic()
        self._last_activity_ts: float = time.monotonic()
        self._connected_until: Optional[float] = None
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
        now = time.monotonic()
        self.touch_activity()
        target = ev.state.lower().strip() or "focus"
        if target == "connected":
            self._connected_until = now + 1.2
        else:
            self._connected_until = None
        hard_cut = target == "alert"
        if self.animator.set_state(target, hard_cut=hard_cut):
            self._state_since = now
            self._dirty = True
        if ev.message:
            self.status_object = ev.message[:14]
            self._dirty = True
        if target not in ("coding", "writing", "thinking"):
            self.animator.streaming_voice = False
        if self._dirty:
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
        self._state_since = time.monotonic()
        self.status_object = f"{ev.source_component[:12]}"
        self._dirty = True
        self.render_mascot()

    def _on_recovered(self, ev: RecoveredEvent) -> None:
        self.touch_activity()
        self.animator.set_state("healing")
        self._state_since = time.monotonic()
        self.status_object = f"{ev.attempt}/{ev.max_attempts}"
        self._dirty = True
        self.render_mascot()

    def _on_evolve(self, ev: EvolveProposal) -> None:
        self.touch_activity()
        if ev.action == "queued":
            self.animator.set_state("evolving")
            self._state_since = time.monotonic()
            self.status_object = ev.proposal_id[:10]
            self._dirty = True
            self.render_mascot()

    def _on_tool_req(self, ev: ToolCallRequested) -> None:
        self.touch_activity()
        self.animator.set_state("alert" if ev.risk_level == "high" else "focused")
        self.status_object = ev.tool[:12]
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

        now = time.monotonic()
        # Connected WiFi-arc pulse is one-shot (1.2s) then returns to focus
        if self._connected_until is not None and now >= self._connected_until:
            self._connected_until = None
            if self.animator.state == "connected":
                self.animator.set_state("focus")
                self._state_since = now
                self._dirty = True

        if (
            self.animator.state != "sleeping"
            and (now - self._last_activity_ts) > self.sleep_after_sec
        ):
            self.animator.set_state("sleeping")
            self.animator.streaming_voice = False
            self._state_since = now
            self.status_object = "60s"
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
        dot = g(DOT_BULLET, self.ascii_mode)

        sprite = self.animator.render(
            color_mode=self.color_mode,
            theme_name=self.theme_name,
            mini=self.mini_mode,
        )
        shadow = Text(g(SHADOW_LINE, self.ascii_mode) * (6 if self.mini_mode else 10), style=t.muted)

        st = self.animator.state
        verb = "ready" if st == "focus" else st
        elapsed = max(0.0, time.monotonic() - self._state_since)
        if st in ("thinking", "coding", "building", "analyzing", "deploying", "healing", "evolving") and not self.reduced_motion:
            line = f"{verb} {dot} {elapsed:.1f}s"
        elif self.status_object and self.status_object != verb:
            line = f"{verb} {dot} {self.status_object[:12]}"
        else:
            line = verb

        st_color = t.danger if st == "alert" else (t.success if st == "healing" else t.text_secondary)
        self.update(
            Group(
                Align.center(sprite),
                Align.center(shadow),
                Text(""),
                Align.center(Text(line[:22], style=st_color, no_wrap=True)),
            )
        )
