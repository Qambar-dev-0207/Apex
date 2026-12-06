"""
MascotPanel widget: animated half-block APEX robot, status line, mood badge,
idle sleep (>60s), and auto-pausing render cadence <=30fps.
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
    ToolCallRequested,
)
from src.ui.pixel.engine import MascotAnimator, SpriteLibrary
from src.ui.theme import get_theme


class MascotPanel(Static):
    """Focusable Armory HUD panel hosting the animated 16x8 half-block mascot."""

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
        self.animator = MascotAnimator(
            library=sprite_library or SpriteLibrary(),
            reduced_motion=reduced_motion,
        )
        self.status_message: str = "systems nominal"
        self.mood: str = "calm"
        self.cognitive_load: str = "low"
        self._last_activity_ts: float = time.monotonic()
        self._paused: bool = False
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [
            self.bus.subscribe(AgentStateChanged, self._on_agent_state),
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

    def _on_agent_state(self, ev: AgentStateChanged) -> None:
        self.touch_activity()
        state_changed = self.animator.set_state(ev.state)
        msg_changed = (ev.message != self.status_message) or (ev.mood != self.mood) or (ev.cognitive_load != self.cognitive_load)
        if ev.message:
            self.status_message = ev.message
        if ev.mood:
            self.mood = ev.mood
        if ev.cognitive_load:
            self.cognitive_load = ev.cognitive_load
        if state_changed or msg_changed:
            self._dirty = True
            self.render_mascot()

    def _on_error(self, ev: ErrorEvent) -> None:
        self.touch_activity()
        self.animator.set_state("alert")
        self.mood = "alert"
        self.status_message = f"{ev.source_component}: {ev.message[:36]}"
        self._dirty = True
        self.render_mascot()

    def _on_recovered(self, ev: RecoveredEvent) -> None:
        self.touch_activity()
        self.animator.set_state("healing")
        self.mood = "recovering"
        self.status_message = f"recovered {ev.source_component} ({ev.recovery_ms:.0f}ms)"
        self._dirty = True
        self.render_mascot()

    def _on_evolve(self, ev: EvolveProposal) -> None:
        self.touch_activity()
        if ev.action == "queued":
            self.animator.set_state("evolving")
            self.mood = "mutating"
            self.status_message = ev.title[:40] or "evaluating proposal"
            self._dirty = True
            self.render_mascot()

    def _on_tool_req(self, ev: ToolCallRequested) -> None:
        self.touch_activity()
        self.animator.set_state("alert" if ev.risk_level == "high" else "focused")
        self.status_message = f"approve {ev.tool}:{ev.action}?"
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
        """
        Called by app render coordinator (<=30fps). Only repaints if dirty.
        Also transitions cleanly to `sleeping` when idle > sleep_after_sec.
        """
        if self._paused:
            return False

        if (
            self.animator.state != "sleeping"
            and (time.monotonic() - self._last_activity_ts) > self.sleep_after_sec
        ):
            self.animator.set_state("sleeping")
            self.mood = "dormant"
            self.status_message = "idle >60s (sleeping)"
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
        )
        title = Text()
        title.append("UNIT // ", style=t.muted)
        title.append(self.animator.state.upper(), style=f"bold {t.primary}")
        title.append(f" [{self.mood}]", style=t.accent if self.mood == "alert" else t.muted)

        speech = Text(f'"{self.status_message[:38]}"', style=t.text, justify="center")
        meta = Text(f"load:{self.cognitive_load}", style=t.muted, justify="center")

        self.update(
            Group(
                title,
                Align.center(sprite),
                speech,
                meta,
            )
        )
