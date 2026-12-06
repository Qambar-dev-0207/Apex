"""
ConversationView (`ReasoningStream`) for APEX Armory HUD v2.1 (Unslopped):
- ZERO bordered message cards
- User line: muted gutter `▎` + `you  <prompt>`
- Assistant block: cyan `▎` gutter while streaming, muted `▎` after;
  L3 header line `APEX · model · latency · tokens` filled as data arrives (no `…`)
- Inline one-line tool rows (`◇ tool  ✓ 0.8s`) with right-aligned duration
- Boot completion emits ONE factual line (`24/24 layers online · 41 ms`); NO greetings,
  NO `"What's the play?"`, NO lingering `"probing…"`, NO `"idle"`/`"standby"` labels.
- Adaptive 90-260 chars/sec smoothing buffer; exports clean transcript on exit.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Dict, List, Optional

from rich.console import Group
from rich.markdown import Markdown
from rich.table import Table
from rich.text import Text
from textual.containers import VerticalScroll
from textual.widgets import Static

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
    TOOL_MORPH,
    g,
)
from src.ui.layers import APEX_LAYERS, LAYER_BY_ID, resolve_layer_id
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


@dataclass
class _ConversationEntry:
    kind: str  # user | answer | socratic | steelman | reasoning | boot_fact
    text: str = ""
    pending_buffer: str = ""
    model: str = ""
    started_ts: float = field(default_factory=time.monotonic)
    finished_ts: Optional[float] = None
    tokens: int = 0
    streaming: bool = False
    collapsed: bool = False


class ReasoningStream(VerticalScroll):
    """Scrollable unbordered center conversation pane."""

    can_focus = True

    def __init__(
        self,
        bus: EventBus,
        *,
        theme_name: str = "armory",
        reduced_motion: bool = False,
        ascii_mode: bool = False,
    ) -> None:
        super().__init__(id="reasoning-stream-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.reduced_motion = reduced_motion
        self.ascii_mode = ascii_mode

        self.entries: List[_ConversationEntry] = []
        self.tool_rows: List[_ToolRow] = []
        self._boot_health: Dict[str, str] = {}
        self._boot_latency_ms: Optional[float] = None
        self._is_thinking: bool = False
        self._thinking_since: float = time.monotonic()
        self._last_tick_ts: float = time.monotonic()
        self._content_widget = Static("", id="reasoning-content")
        self._dirty: bool = True
        self._unsubs = []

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
        """Return ONE factual summary line from real boot health checks (empty until checked)."""
        if not self._boot_health:
            return ""
        total = len(APEX_LAYERS)
        degraded = [k for k, v in self._boot_health.items() if v == "degraded"]
        failed = [k for k, v in self._boot_health.items() if v in ("failed", "offline")]
        online = max(0, total - len(degraded) - len(failed))
        parts = [f"{online}/{total} layers online"]
        if degraded:
            parts.append(f"{len(degraded)} degraded: {', '.join(degraded[:3])}")
        if failed:
            parts.append(f"{len(failed)} offline: {', '.join(failed[:3])}")
        if self._boot_latency_ms is not None:
            parts.append(f"{int(round(self._boot_latency_ms))} ms")
        return " · ".join(parts)

    def _on_boot_step(self, ev: BootStepEvent) -> None:
        if ev.layer:
            st = ev.status.lower()
            if st != "checking":
                self._boot_health[ev.layer] = st
            if ev.latency_ms is not None:
                self._boot_latency_ms = ev.latency_ms
            summary = self.format_boot_summary()
            if summary:
                if self.entries and self.entries[0].kind == "boot_fact":
                    self.entries[0].text = summary
                else:
                    self.entries.insert(0, _ConversationEntry(kind="boot_fact", text=summary))
                self._dirty = True
                self.refresh_view()

    def _on_user_input(self, ev: InputSubmitted) -> None:
        self.entries.append(_ConversationEntry(kind="user", text=ev.text, streaming=False))
        self._is_thinking = True
        self._thinking_since = time.monotonic()
        self._dirty = True
        self.refresh_view()
        self.scroll_end(animate=False)

    def _on_token(self, ev: TokenStream) -> None:
        sec = (ev.section or "answer").lower()
        self._is_thinking = bool(ev.thinking and not ev.done)
        model_label = ev.model or ""

        if not self.entries or self.entries[-1].kind != sec or (not self.entries[-1].streaming and sec == "answer"):
            self.entries.append(
                _ConversationEntry(
                    kind=sec,
                    model=model_label,
                    collapsed=(sec in ("socratic", "steelman")),
                    streaming=not ev.done,
                )
            )
        entry = self.entries[-1]
        if ev.model:
            entry.model = ev.model
        if ev.delta:
            if self.reduced_motion:
                entry.text += ev.delta
            else:
                entry.pending_buffer += ev.delta
            entry.tokens += max(1, len(ev.delta.split()))
        if ev.done:
            entry.streaming = False
            entry.finished_ts = time.monotonic()
        else:
            entry.streaming = True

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
            else:
                target.status = "morphing"
                target.morph_started_ts = time.monotonic()
        else:
            target.status = "error"
        self.tool_rows = self.tool_rows[-6:]
        self._dirty = True
        self.refresh_view()

    def tick_motion(self, now_ts: Optional[float] = None) -> None:
        ts = time.monotonic() if now_ts is None else now_ts
        dt = max(0.001, ts - self._last_tick_ts)
        self._last_tick_ts = ts
        dirty = False

        for entry in self.entries:
            if entry.pending_buffer:
                if self.reduced_motion:
                    entry.text += entry.pending_buffer
                    entry.pending_buffer = ""
                else:
                    backlog = len(entry.pending_buffer)
                    cps = 260.0 if not entry.streaming else min(260.0, max(90.0, 90.0 + backlog * 2.5))
                    take = max(1, int(round(cps * dt)))
                    if not entry.streaming and backlog <= 60:
                        take = max(take, int(round(backlog / max(0.05, 0.25 - (ts - (entry.finished_ts or ts))))))
                    entry.text += entry.pending_buffer[:take]
                    entry.pending_buffer = entry.pending_buffer[take:]
                dirty = True
            elif entry.streaming and not self.reduced_motion:
                dirty = True

        if self._is_thinking and not self.reduced_motion:
            dirty = True

        for tr in self.tool_rows:
            if tr.status == "running" and not self.reduced_motion:
                dirty = True
            elif tr.status == "morphing":
                if (ts - tr.morph_started_ts) >= 0.16:
                    tr.status = "done"
                dirty = True

        if dirty:
            self._dirty = True
            self.refresh_view()

    def export_transcript_text(self) -> str:
        lines: List[str] = ["", "=== APEX SESSION TRANSCRIPT ==="]
        for entry in self.entries:
            full = (entry.text + entry.pending_buffer).strip()
            if not full:
                continue
            if entry.kind == "user":
                lines.append(f"\n> {full}")
            elif entry.kind == "boot_fact":
                lines.append(full)
            else:
                tag = entry.model or "APEX"
                lines.append(f"\n[{tag}]\n{full}")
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

        for entry in self.entries[-14:]:
            if entry.kind == "boot_fact":
                items.append(Text(entry.text, style=t.muted))
                items.append(Text(""))
                continue

            if entry.kind == "user":
                u_txt = Text()
                u_txt.append(f"{gutter} you  ", style=t.muted)
                u_txt.append(entry.text, style=f"bold {t.text}")
                items.append(u_txt)
                items.append(Text(""))
                continue

            if entry.kind in ("socratic", "steelman"):
                lbl = "SOCRATIC" if entry.kind == "socratic" else "STEELMAN"
                body = entry.text.strip()
                if entry.collapsed and body:
                    body = body.splitlines()[0][:64]
                items.append(Text(f"{gutter} {lbl}", style=t.muted))
                items.append(Text(f"{gutter} {body}", style=t.text_secondary))
                items.append(Text(""))
                continue

            # Borderless assistant entry: cyan gutter while streaming, muted after
            g_col = t.primary if entry.streaming else t.muted
            meta = ["APEX"]
            if entry.model:
                meta.append(entry.model)
            elapsed = ((entry.finished_ts or now) - entry.started_ts) if (entry.tokens or entry.finished_ts) else 0.0
            if elapsed > 0 and not entry.streaming:
                meta.append(f"{elapsed:.1f}s")
            if entry.tokens > 0:
                meta.append(f"{entry.tokens} tok")

            hdr = Text()
            hdr.append(f"{gutter} ", style=g_col)
            hdr.append(f" {dot_b} ".join(meta), style=t.muted)
            items.append(hdr)

            body_str = entry.text
            if entry.streaming and not self.reduced_motion:
                body_str += caret
            if "```" in body_str or "**" in body_str:
                items.append(Markdown(body_str))
            else:
                for line in body_str.splitlines() or [""]:
                    row_t = Text()
                    row_t.append(f"{gutter} ", style=g_col)
                    row_t.append(line, style=t.text)
                    items.append(row_t)
            items.append(Text(""))

        if self._is_thinking:
            el = max(0.0, now - self._thinking_since)
            th = Text()
            th.append(f"{gutter} ", style=t.primary)
            th.append(f"thinking {dot_b} {el:.1f}s", style=t.muted)
            items.append(th)

        # Inline one-line tool rows with right-aligned duration
        for tr in self.tool_rows[-4:]:
            row_tbl = Table.grid(expand=True)
            row_tbl.add_column(ratio=1, no_wrap=True)
            row_tbl.add_column(justify="right", width=12, no_wrap=True)

            left = Text(no_wrap=True)
            if tr.status == "running":
                bar = g(SHADE_DARK, self.ascii_mode) * 5 + g(SHADE_LIGHT, self.ascii_mode) * 3
                left.append(f"{dia} {tr.name}  {bar}", style=t.primary)
                dur = (tr.duration_ms / 1000.0) if (self.reduced_motion and tr.duration_ms > 0) else (0.0 if self.reduced_motion else (now - tr.started_ts))
                right = Text(f"{dur:.1f}s", style=t.muted)
            elif tr.status == "morphing":
                step = min(3, int((now - tr.morph_started_ts) / 0.04))
                left.append(f"{dia} {tr.name}  {g(TOOL_MORPH[step], self.ascii_mode)}", style=t.success)
                right = Text(f"{(tr.duration_ms / 1000.0):.1f}s", style=t.muted)
            elif tr.status == "error":
                left.append(f"{dia} {tr.name}  {g(CROSS, self.ascii_mode)}", style=t.danger)
                right = Text(f"{(tr.duration_ms / 1000.0):.1f}s", style=t.danger)
            else:
                left.append(f"{dia} {tr.name}", style=t.text_secondary)
                right = Text(f"{g(CHECK, self.ascii_mode)} {(tr.duration_ms / 1000.0):.1f}s", style=t.success)

            row_tbl.add_row(left, right)
            items.append(row_tbl)

        self._content_widget.update(Group(*items))
