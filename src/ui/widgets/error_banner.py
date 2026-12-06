"""
ErrorBanner: top alert strip for ErrorEvent & green self-healing RecoveredEvent line.
"""

from __future__ import annotations

from typing import Optional

from rich.text import Text
from textual.widgets import Static

from src.ui.events import ErrorEvent, EventBus, RecoveredEvent
from src.ui.theme import get_theme


class ErrorBanner(Static):
    """Alert strip surfacing errors cleanly and celebrating automatic recovery."""

    def __init__(self, bus: EventBus, *, theme_name: str = "armory") -> None:
        super().__init__(id="error-banner")
        self.bus = bus
        self.theme_name = theme_name
        self._clear_timer = None
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [
            self.bus.subscribe(ErrorEvent, self._on_error),
            self.bus.subscribe(RecoveredEvent, self._on_recovered),
        ]

    def on_unmount(self) -> None:
        if self._clear_timer is not None:
            self._clear_timer.stop()
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name

    def _on_error(self, ev: ErrorEvent) -> None:
        t = get_theme(self.theme_name)
        retry = f" [retry {ev.retry_attempt}/{ev.max_retries}]" if ev.max_retries else ""
        msg = Text()
        msg.append(f"ALERT [{ev.source_component}] ", style=f"bold {t.danger}")
        msg.append(f"{ev.message}{retry}", style=t.text)
        self.remove_class("recovered")
        self.add_class("visible")
        self.update(msg)

    def _on_recovered(self, ev: RecoveredEvent) -> None:
        t = get_theme(self.theme_name)
        msg = Text()
        msg.append(f"RECOVERED [{ev.source_component}] ", style=f"bold {t.success}")
        msg.append(
            f"{ev.detail or 'service restored'} in {ev.recovery_ms:.0f}ms (attempt {ev.attempt}/{ev.max_attempts})",
            style=t.text,
        )
        self.remove_class("visible")
        self.add_class("visible", "recovered")
        self.update(msg)
        if self._clear_timer is not None:
            self._clear_timer.stop()
        self._clear_timer = self.set_timer(3.5, self._hide)

    def _hide(self) -> None:
        self.remove_class("visible", "recovered")
        self.update("")
