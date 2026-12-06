"""
ToolCallApproval modal: risky shell/filesystem approval with y/n/e/a keys & countdown.
"""

from __future__ import annotations

from typing import Optional, Tuple, Union

from rich.text import Text
from textual.binding import Binding
from textual.containers import Horizontal, Vertical
from textual.screen import ModalScreen
from textual.widgets import Button, Input, Static

from src.ui.events import ToolCallRequested
from src.ui.theme import get_theme

ApprovalResult = Union[str, Tuple[str, Optional[str]]]


class ToolCallApproval(ModalScreen[ApprovalResult]):
    """Interactive approval modal for risky tool executions."""

    BINDINGS = [
        Binding("y", "choose_allow", "Allow"),
        Binding("n", "choose_deny", "Deny"),
        Binding("escape", "choose_deny", "Deny"),
        Binding("e", "toggle_edit", "Edit"),
        Binding("a", "choose_always", "Always"),
    ]

    def __init__(self, event: ToolCallRequested, *, theme_name: str = "armory") -> None:
        super().__init__()
        self.event = event
        self.theme_name = theme_name
        self.remaining_sec: int = max(1, int(event.timeout_sec or 20))
        self.editing: bool = False
        self._dismissed: bool = False
        self._timer = None

    def compose(self):
        t = get_theme(self.theme_name)
        ev = self.event
        risk_color = t.danger if ev.risk_level == "high" else (t.accent if ev.risk_level == "medium" else t.primary)

        with Vertical(id="approval-card"):
            yield Static(
                Text(f"TOOL APPROVAL REQUIRED // {ev.tool.upper()}:{ev.action}", style=f"bold {risk_color}"),
                id="approval-title",
            )
            yield Static(
                Text(
                    f"risk={ev.risk_level.upper()}   sandboxed={'YES' if ev.sandboxed else 'NO'}",
                    style=t.muted,
                )
            )
            yield Static(Text(f"\n  $ {ev.command}\n", style=f"bold {t.text}"), id="approval-cmd-view")
            edit_input = Input(value=ev.command, id="approval-edit-input")
            edit_input.styles.display = "none"
            edit_input.can_focus = False
            yield edit_input
            yield Static("", id="approval-countdown")
            with Horizontal(id="approval-buttons"):
                yield Button("[y] Allow", id="btn-allow", variant="success")
                yield Button("[n] Deny", id="btn-deny", variant="error")
                yield Button("[e] Edit", id="btn-edit")
                yield Button("[a] Always", id="btn-always", variant="primary")

    def on_mount(self) -> None:
        self._update_countdown_label()
        self._timer = self.set_interval(1.0, self._tick)
        try:
            self.query_one("#btn-allow", Button).focus()
        except Exception:
            pass

    def on_unmount(self) -> None:
        if self._timer is not None:
            self._timer.stop()
            self._timer = None

    def on_screen_suspend(self) -> None:
        if self._timer is not None:
            self._timer.stop()
            self._timer = None

    def _safe_dismiss(self, result: ApprovalResult) -> None:
        if self._dismissed:
            return
        self._dismissed = True
        if self._timer is not None:
            self._timer.stop()
            self._timer = None
        try:
            self.dismiss(result)
        except Exception:
            pass

    def _update_countdown_label(self) -> None:
        if self._dismissed or not self.is_mounted:
            return
        t = get_theme(self.theme_name)
        try:
            self.query_one("#approval-countdown", Static).update(
                Text(f"Auto-deny in {self.remaining_sec}s  (keys: y / n / e / a)", style=t.muted)
            )
        except Exception:
            pass

    def _tick(self) -> None:
        if self._dismissed:
            return
        self.remaining_sec -= 1
        if self.remaining_sec <= 0:
            self._safe_dismiss("deny")
            return
        try:
            self.query_one("#approval-card", Vertical).toggle_class("pulse-alt")
        except Exception:
            pass
        self._update_countdown_label()

    def check_action(self, action: str, parameters: tuple[object, ...]) -> bool | None:
        if self.editing and isinstance(self.focused, Input):
            return action == "choose_deny" and parameters == ()
        return True

    def action_choose_allow(self) -> None:
        self._safe_dismiss("allow")

    def action_choose_deny(self) -> None:
        self._safe_dismiss("deny")

    def action_choose_always(self) -> None:
        self._safe_dismiss("always")

    def action_toggle_edit(self) -> None:
        self.editing = True
        inp = self.query_one("#approval-edit-input", Input)
        inp.can_focus = True
        inp.styles.display = "block"
        inp.focus()

    def on_input_submitted(self, event: Input.Submitted) -> None:
        if event.input.id == "approval-edit-input":
            self._safe_dismiss(("edit", event.value.strip() or self.event.command))

    def on_button_pressed(self, event: Button.Pressed) -> None:
        bid = event.button.id
        if bid == "btn-allow":
            self.action_choose_allow()
        elif bid == "btn-deny":
            self.action_choose_deny()
        elif bid == "btn-always":
            self.action_choose_always()
        elif bid == "btn-edit":
            self.action_toggle_edit()
