"""
EvolvePanel: SelfEvolver proposal diff viewer with accept/reject/defer actions & timeline.
"""

from __future__ import annotations

from typing import Dict, List, Optional

from rich.console import Group
from rich.text import Text
from textual.events import Key
from textual.widgets import Static

from src.ui.events import EventBus, EvolveProposal, ToastEvent
from src.ui.theme import get_theme


class EvolvePanel(Static):
    """Displays `/evolve` improvement proposals, colorized diff, and resolution timeline."""

    can_focus = True

    def __init__(self, bus: EventBus, *, theme_name: str = "armory") -> None:
        super().__init__(id="evolve-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.proposals: Dict[str, EvolveProposal] = {}
        self.selected_id: Optional[str] = None
        self.timeline: List[str] = []
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(EvolveProposal, self._on_proposal)]
        self.refresh_view(force=True)

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._dirty = True
        self.refresh_view(force=True)

    def _on_proposal(self, ev: EvolveProposal) -> None:
        self.proposals[ev.proposal_id] = ev
        if self.selected_id is None or ev.action == "queued":
            self.selected_id = ev.proposal_id
        if ev.action in ("accepted", "rejected", "deferred", "applied", "rolled_back"):
            self.timeline.insert(0, f"{ev.proposal_id}: {ev.action}")
            self.timeline = self.timeline[:4]
        self._dirty = True
        self.refresh_view()

    def decide_current(self, decision: str) -> None:
        if not self.selected_id or self.selected_id not in self.proposals:
            return
        cur = self.proposals[self.selected_id]
        updated = EvolveProposal(
            proposal_id=cur.proposal_id,
            action=decision,
            title=cur.title,
            target_file=cur.target_file,
            rationale=cur.rationale,
            priority=cur.priority,
            diff_text=cur.diff_text,
            status=decision,
            source="tui",
        )
        self.bus.publish_nowait(updated)
        self.bus.publish_nowait(
            ToastEvent(
                level="success" if decision == "accepted" else "info",
                title="SelfEvolver",
                message=f"{cur.proposal_id} -> {decision}",
            )
        )

    def on_key(self, event: Key) -> None:
        if not self.has_focus or not self.selected_id:
            return
        if event.key == "a":
            self.decide_current("accepted")
            event.prevent_default()
        elif event.key == "r":
            self.decide_current("rejected")
            event.prevent_default()
        elif event.key == "d":
            self.decide_current("deferred")
            event.prevent_default()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        hdr = Text("EVOLVE // ", style=t.muted)
        hdr.append(f"{len(self.proposals)} PROPOSALS", style=f"bold {t.secondary if self.proposals else t.muted}")

        if not self.selected_id or self.selected_id not in self.proposals:
            self.update(Group(hdr, Text("Run /evolve to queue AST diffs", style=t.muted)))
            return

        cur = self.proposals[self.selected_id]
        meta = Text()
        meta.append(f"P{cur.priority} {cur.title[:28]} ", style=f"bold {t.text}")
        meta.append(f"[{cur.status}]\n", style=t.success if cur.status == "accepted" else t.accent)
        meta.append(f"{cur.target_file[:32]}\n", style=t.muted)

        diff = Text()
        for raw in (cur.diff_text or "").splitlines()[:6]:
            style = t.success if raw.startswith("+") else (t.danger if raw.startswith("-") else t.muted)
            diff.append(raw[:34] + "\n", style=style)

        actions = Text("[a] Accept  [r] Reject  [d] Defer", style=f"bold {t.primary}")
        rows = [hdr, meta, diff, actions]
        if self.timeline:
            rows.append(Text("history: " + " | ".join(self.timeline[:2]), style=t.muted))
        self.update(Group(*rows))
