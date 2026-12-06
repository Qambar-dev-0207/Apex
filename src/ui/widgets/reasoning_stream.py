"""
ConversationView (`ReasoningStream`) for APEX Armory HUD v2:
- User line: amber `▎` gutter bar (`▎ you   <prompt>`)
- Assistant rounded card (`╭─ APEX · model · 1.2s · 412 tok ─╮`)
- Adaptive 90-260 chars/sec token smoothing buffer (never raw dump; <=250ms tail flush)
- Traveling top-border sweep while streaming -> completion check pulse
- Truthful local-time greeting (`TimeContext`) + real boot health summary (no lies!)
- Inline collapsible tool rows: 3-frame expand, orbiting spinner, morph `◦ ○ ● ✓` at 40ms/step
- Never prints `[DEBUG]` or status bars inside conversation; exports clean transcript on exit.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from rich.box import ROUNDED
from rich.console import Group
from rich.markdown import Markdown
from rich.panel import Panel
from rich.table import Table
from rich.text import Text
from textual.containers import VerticalScroll
from textual.widgets import Static

from src.core.time_context import TimeContext
from src.ui.events import (
    BootStepEvent,
    EventBus,
    InputSubmitted,
    SandboxOutputEvent,
    TokenStream,
    ToolCallFinished,
    ToolCallRequested,
)
from src.ui.glyphs import (
    CARET_BLOCK,
    CHECK,
    CROSS,
    DIAMOND_HOLLOW,
    DOT_BULLET,
    GUTTER_BAR,
    SHADE_DARK,
    SHADE_LIGHT,
    SPINNER_ORBIT,
    TOOL_MORPH,
    g,
)
from src.ui.layers import APEX_LAYERS
from src.ui.theme import get_theme


@dataclass
class _ToolRow:
    tool_id: str
    name: str
    status: str = "running"  # running | morphing | done | error
    started_ts: float = field(default_factory=time.monotonic)
    duration_ms: float = 0.0
    summary: str = ""
    morph_started_ts: float = 0.0
    collapsed: bool = False


@dataclass
class _ConversationCard:
    kind: str  # user | assistant | socratic | steelman | reasoning | boot_greeting
    text: str = ""
    pending_buffer: str = ""
    model: str = "APEX"
    started_ts: float = field(default_factory=time.monotonic)
    finished_ts: Optional[float] = None
    tokens: int = 0
    streaming: bool = False
    collapsed: bool = False


class ReasoningStream(VerticalScroll):
    """Mission Control conversation & streaming reasoning panel."""

    can_focus = True

    def __init__(
        self,
        bus: EventBus,
        *,
        theme_name: str = "armory",
        reduced_motion: bool = False,
        ascii_mode: bool = False,
    ) -> None:
        super().__init__(id="reasoning-stream-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.reduced_motion = reduced_motion
        self.ascii_mode = ascii_mode

        self.entries: List[_ConversationCard] = []
        self.tool_rows: List[_ToolRow] = []
        self._boot_health: Dict[str, str] = {}
        self._is_thinking: bool = False
        self._thinking_since: float = time.monotonic()
        self._last_tick_ts: float = time.monotonic()
        self._content_widget = Static("", id="reasoning-content")
        self._dirty: bool = True
        self._unsubs = []

        self._seed_initial_greeting()

    def _seed_initial_greeting(self) -> None:
        greeting = f"{TimeContext.greeting()}. What's the play?"
        stamp = TimeContext.now_human()
        self.entries.append(
            _ConversationCard(
                kind="boot_greeting",
                text=f"{greeting}\n{stamp}\nLayers: probing health...",
                model="System",
                streaming=False,
            )
        )

    def compose(self):
        yield self._content_widget

    def on_mount(self) -> None:
        self._unsubs = [
            self.bus.subscribe(TokenStream, self._on_token),
            self.bus.subscribe(InputSubmitted, self._on_user_input),
            self.bus.subscribe(BootStepEvent, self._on_boot_step),
            self.bus.subscribe(ToolCallRequested, self._on_tool_req),
            self.bus.subscribe(SandboxOutputEvent, self._on_sandbox),
            self.bus.subscribe(ToolCallFinished, self._on_tool_done),
        ]
        self.refresh_view(force=True)

    def on_unmount(self) -> None:
        for u in self._unsubs:
            u()
        self._unsubs.clear()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self._dirty = True
        self.refresh_view(force=True)

    def set_reduced_motion(self, reduced: bool) -> None:
        self.reduced_motion = reduced
        if reduced:
            # Flush pending smooth buffers cleanly
            for card in self.entries:
                if card.pending_buffer:
                    card.text += card.pending_buffer
                    card.pending_buffer = ""
        self._dirty = True
        self.refresh_view(force=True)

    def clear_stream(self) -> None:
        self.entries.clear()
        self.tool_rows.clear()
        self._is_thinking = False
        self._seed_initial_greeting()
        self._dirty = True
        self.refresh_view(force=True)

    def toggle_collapsible(self, section: str) -> None:
        key = section.lower()
        for entry in self.entries:
            if entry.kind == key:
                entry.collapsed = not entry.collapsed
        self._dirty = True
        self.refresh_view(force=True)

    def format_boot_summary(self) -> str:
        """Build truthful layer status from real health checks (NEVER hardcoded 100%)."""
        total = len(APEX_LAYERS)
        if not self._boot_health:
            return f"0/{total} layers probed (standby)"
        degraded = [k for k, v in self._boot_health.items() if v == "degraded"]
        failed = [k for k, v in self._boot_health.items() if v in ("failed", "offline")]
        online = max(0, total - len(degraded) - len(failed))
        parts = [f"{online}/{total} layers online"]
        if degraded:
            parts.append(f"{len(degraded)} degraded: {', '.join(degraded[:3])}")
        if failed:
            parts.append(f"{len(failed)} offline: {', '.join(failed[:3])}")
        return ", ".join(parts)

    def _on_boot_step(self, ev: BootStepEvent) -> None:
        if ev.layer:
            self._boot_health[ev.layer] = ev.status.lower()
            if self.entries and self.entries[0].kind == "boot_greeting":
                greeting = f"{TimeContext.greeting()}. What's the play?"
                stamp = TimeContext.now_human()
                self.entries[0].text = f"{greeting}\n{stamp}\n{self.format_boot_summary()}"
                self._dirty = True
                self.refresh_view()

    def _on_user_input(self, ev: InputSubmitted) -> None:
        self.entries.append(_ConversationCard(kind="user", text=ev.text, streaming=False))
        self._is_thinking = True
        self._thinking_since = time.monotonic()
        self._dirty = True
        self.refresh_view()
        self.scroll_end(animate=False)

    def _on_token(self, ev: TokenStream) -> None:
        sec = (ev.section or "answer").lower()
        self._is_thinking = bool(ev.thinking and not ev.done)
        model_label = ev.model or "APEX"

        if not self.entries or self.entries[-1].kind != sec or (not self.entries[-1].streaming and sec == "answer"):
            self.entries.append(
                _ConversationCard(
                    kind=sec,
                    model=model_label,
                    collapsed=(sec in ("socratic", "steelman")),
                    streaming=not ev.done,
                )
            )
        card = self.entries[-1]
        if ev.model:
            card.model = ev.model
        if ev.delta:
            if self.reduced_motion:
                card.text += ev.delta
            else:
                card.pending_buffer += ev.delta
            card.tokens += max(1, len(ev.delta.split()))
        if ev.done:
            card.streaming = False
            card.finished_ts = time.monotonic()
        else:
            card.streaming = True

        if len(self.entries) > 40:
            self.entries = self.entries[-40:]
        self._dirty = True
        self.refresh_view()
        self.scroll_end(animate=False)

    def _on_tool_req(self, ev: ToolCallRequested) -> None:
        self.tool_rows.append(
            _ToolRow(tool_id=ev.request_id or ev.tool, name=f"{ev.tool}.{ev.action}", status="running")
        )
        self.tool_rows = self.tool_rows[-6:]
        self._dirty = True
        self.refresh_view()

    def _on_sandbox(self, ev: SandboxOutputEvent) -> None:
        if not self.tool_rows:
            lbl = ev.run_id if "." in ev.run_id else "sandbox.exec"
            self.tool_rows.append(_ToolRow(tool_id=ev.run_id, name=lbl, status="running"))
        last = self.tool_rows[-1]
        last.duration_ms = ev.elapsed_sec * 1000.0
        if ev.finished and last.status == "running":
            last.status = "morphing"
            last.morph_started_ts = time.monotonic()
        self._dirty = True
        self.refresh_view()

    def _on_tool_done(self, ev: ToolCallFinished) -> None:
        target = next((r for r in reversed(self.tool_rows) if r.name.startswith(ev.tool)), None)
        if target is None:
            target = _ToolRow(tool_id=ev.request_id or ev.tool, name=f"{ev.tool}.{ev.action}")
            self.tool_rows.append(target)
        target.duration_ms = ev.duration_ms
        target.summary = ev.output or ev.error
        if ev.success:
            if self.reduced_motion:
                target.status = "done"
                target.collapsed = True
            else:
                target.status = "morphing"
                target.morph_started_ts = time.monotonic()
        else:
            target.status = "error"
            target.collapsed = True
        self.tool_rows = self.tool_rows[-6:]
        self._dirty = True
        self.refresh_view()

    def tick_motion(self, now_ts: Optional[float] = None) -> None:
        """Advance smooth token buffer (90-260 cps), border sweep, and tool morphing."""
        ts = time.monotonic() if now_ts is None else now_ts
        dt = max(0.001, ts - self._last_tick_ts)
        self._last_tick_ts = ts
        dirty = False

        # Adaptive token buffer drain (90..260 cps; <=250ms tail drain once streaming ends)
        for card in self.entries:
            if card.pending_buffer:
                if self.reduced_motion:
                    card.text += card.pending_buffer
                    card.pending_buffer = ""
                else:
                    backlog = len(card.pending_buffer)
                    cps = 260.0 if not card.streaming else min(260.0, max(90.0, 90.0 + backlog * 2.5))
                    take = max(1, int(round(cps * dt)))
                    if not card.streaming and backlog <= 60:
                        take = max(take, int(round(backlog / max(0.05, 0.25 - (ts - (card.finished_ts or ts))))))
                    card.text += card.pending_buffer[:take]
                    card.pending_buffer = card.pending_buffer[take:]
                dirty = True
            elif card.streaming and not self.reduced_motion:
                dirty = True

        if self._is_thinking and not self.reduced_motion:
            dirty = True

        # Tool morph sequence: ◦ ○ ● ✓ at 40ms/step (4 steps = 160ms) -> collapse
        for tr in self.tool_rows:
            if tr.status == "running" and not self.reduced_motion:
                dirty = True
            elif tr.status == "morphing":
                if (ts - tr.morph_started_ts) >= 0.16:
                    tr.status = "done"
                    tr.collapsed = True
                dirty = True

        if dirty:
            self._dirty = True
            self.refresh_view()

    def export_transcript_text(self) -> str:
        """Render full clean transcript for printing to normal buffer upon HUD exit."""
        lines: List[str] = ["", "=== APEX SESSION TRANSCRIPT ==="]
        for card in self.entries:
            full = (card.text + card.pending_buffer).strip()
            if not full:
                continue
            if card.kind == "user":
                lines.append(f"\n> {full}")
            elif card.kind == "boot_greeting":
                lines.append(full)
            else:
                lines.append(f"\n[{card.model}]\n{full}")
        lines.append("=== END SESSION ===\n")
        return "\n".join(lines)

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)
        now = time.monotonic()

        items = []
        dot_b = g(DOT_BULLET, self.ascii_mode)
        gutter = g(GUTTER_BAR, self.ascii_mode)
        caret = g(CARET_BLOCK, self.ascii_mode)
        dia = g(DIAMOND_HOLLOW, self.ascii_mode)

        for card in self.entries[-14:]:
            if card.kind == "user":
                u_txt = Text()
                u_txt.append(f"{gutter} you  ", style=f"bold {t.accent}")
                u_txt.append(card.text, style=f"bold {t.text}")
                items.append(u_txt)
                items.append(Text(""))
                continue

            if card.kind in ("socratic", "steelman"):
                lbl = "SOCRATIC" if card.kind == "socratic" else "STEELMAN"
                body = card.text.strip()
                if card.collapsed and body:
                    body = body.splitlines()[0][:64] + " [...]"
                items.append(
                    Panel(
                        Text(body or "...", style=t.text_secondary),
                        title=f"{lbl} [{'collapsed' if card.collapsed else 'open'}]",
                        border_style=t.border,
                        box=ROUNDED,
                    )
                )
                continue

            # Assistant or Boot Greeting rounded card
            elapsed = ((card.finished_ts or now) - card.started_ts) if card.tokens else 0.0
            meta_parts = [card.model]
            if elapsed > 0:
                meta_parts.append(f"{elapsed:.1f}s")
            if card.tokens > 0:
                meta_parts.append(f"{card.tokens} tok")
            header_title = f"APEX {dot_b} {f' {dot_b} '.join(meta_parts)}"
            if not card.streaming and card.finished_ts is not None:
                header_title = f"{g(CHECK, self.ascii_mode)} {header_title}"

            border_col = t.primary if (card.streaming or card.kind == "boot_greeting") else t.border
            body_str = card.text
            if card.streaming and not self.reduced_motion:
                body_str += f" {caret}"

            if "```" in body_str or "**" in body_str:
                inner = Markdown(body_str)
            else:
                inner = Text(body_str, style=t.text)

            items.append(
                Panel(
                    inner,
                    title=header_title,
                    title_align="left",
                    border_style=border_col,
                    box=ROUNDED,
                    padding=(0, 1),
                )
            )

        if self._is_thinking:
            # 1.2s shimmer period across "thinking..."
            phase = ((now - self._thinking_since) % 1.2) / 1.2
            shimmer = Text("thinking...", style=t.primary if phase < 0.5 else t.secondary)
            items.append(shimmer)

        # Inline Tool Rows
        for tr in self.tool_rows[-4:]:
            row_tbl = Table.grid(expand=True)
            row_tbl.add_column(ratio=1, no_wrap=True)
            row_tbl.add_column(justify="right", width=16, no_wrap=True)

            left = Text(no_wrap=True)
            if tr.status == "running":
                sp_idx = 0 if self.reduced_motion else (int(now * 10) % len(SPINNER_ORBIT))
                sp = g(SPINNER_ORBIT[sp_idx], self.ascii_mode)
                bar = (
                    g(SHADE_DARK, self.ascii_mode) * 4
                    + g(SHADE_LIGHT, self.ascii_mode) * 4
                )
                left.append(f"  {dia} {tr.name}  {bar} {sp} running", style=t.primary)
                dur_val = (tr.duration_ms / 1000.0) if (self.reduced_motion and tr.duration_ms > 0) else (0.0 if self.reduced_motion else (now - tr.started_ts))
                right = Text(f"{dur_val:.1f}s", style=t.muted)
            elif tr.status == "morphing":
                step = min(3, int((now - tr.morph_started_ts) / 0.04))
                glyph = g(TOOL_MORPH[step], self.ascii_mode)
                left.append(f"  {dia} {tr.name}  {glyph}", style=t.success)
                right = Text(f"{(tr.duration_ms / 1000.0):.1f}s", style=t.muted)
            elif tr.status == "error":
                left.append(f"  {dia} {tr.name}  {g(CROSS, self.ascii_mode)} {tr.summary[:34]}", style=t.danger)
                right = Text(f"{(tr.duration_ms / 1000.0):.1f}s", style=t.danger)
            else:
                left.append(f"  {dia} {tr.name}  {g(CHECK, self.ascii_mode)} {tr.summary[:36]}", style=t.text_secondary)
                right = Text(f"{(tr.duration_ms / 1000.0):.1f}s", style=t.muted)

            row_tbl.add_row(left, right)
            items.append(row_tbl)

        self._content_widget.update(Group(*items))
