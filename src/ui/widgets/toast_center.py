"""
ToastCenter: auto-dismissing overlay notification stack.
"""

from __future__ import annotations

import time
from dataclasses import dataclass
from typing import List

from rich.console import Group
from rich.panel import Panel
from rich.text import Text
from textual.widgets import Static

from src.ui.events import EventBus, ToastEvent
from src.ui.theme import get_theme


@dataclass
class _ActiveToast:
    level: str
    title: str
    message: str
    expires_at: float


class ToastCenter(Static):
    """Non-blocking toast stack docked top-right on the overlay layer."""

    def __init__(self, bus: EventBus, *, theme_name: str = "armory") -> None:
        super().__init__(id="toast-center")
        self.bus = bus
        self.theme_name = theme_name
        self.toasts: List[_ActiveToast] = []
        self._timer = None
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(ToastEvent, self._on_toast)]
        self._timer = self.set_interval(0.5, self._prune_expired)
        self.refresh_view()

    def on_unmount(self) -> None:
        if self._timer is not None:
            self._timer.stop()
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self.refresh_view()

    def _on_toast(self, ev: ToastEvent) -> None:
        self.toasts.append(
            _ActiveToast(
                level=ev.level,
                title=ev.title,
                message=ev.message,
                expires_at=time.monotonic() + max(0.8, float(ev.duration_sec)),
            )
        )
        self.toasts = self.toasts[-3:]
        self.refresh_view()

    def _prune_expired(self) -> None:
        now = time.monotonic()
        kept = [item for item in self.toasts if item.expires_at > now]
        if len(kept) != len(self.toasts):
            self.toasts = kept
            self.refresh_view()

    def refresh_view(self) -> None:
        if not self.toasts:
            self.styles.display = "none"
            self.update("")
            return
        self.styles.display = "block"
        t = get_theme(self.theme_name)
        panels = []
        for toast in self.toasts:
            col = t.danger if toast.level == "error" else (t.accent if toast.level == "warn" else (t.success if toast.level == "success" else t.primary))
            panels.append(
                Panel(
                    Text(toast.message, style=t.text),
                    title=toast.title or toast.level.upper(),
                    border_style=col,
                )
            )
        self.update(Group(*panels))
