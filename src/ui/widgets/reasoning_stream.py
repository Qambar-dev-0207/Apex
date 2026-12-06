"""
ReasoningStream: live conversation & reasoning stream with typewriter cursor glow,
shimmer thinking indicator, collapsible Socratic/Steelman blocks, and Markdown code blocks.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List

from rich.console import Group
from rich.markdown import Markdown
from rich.panel import Panel
from rich.text import Text
from textual.containers import VerticalScroll
from textual.widgets import Static

from src.ui.events import EventBus, InputSubmitted, TokenStream
from src.ui.theme import get_theme


@dataclass
class _StreamEntry:
    section: str  # user | reasoning | socratic | steelman | answer | code
    content: str = ""
    collapsed: bool = False
    streaming: bool = False


class ReasoningStream(VerticalScroll):
    """Main scrollable conversation, reasoning, critique, and code output stream."""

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
        self.entries: List[_StreamEntry] = []
        self._shimmer_idx: int = 0
        self._is_thinking: bool = False
        self._dirty: bool = True
        self._content_widget = Static("", id="reasoning-content")
        self._unsubs = []

    def compose(self):
        yield self._content_widget

    def on_mount(self) -> None:
        self._unsubs = [
            self.bus.subscribe(TokenStream, self._on_token),
            self.bus.subscribe(InputSubmitted, self._on_user_input),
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
        self._dirty = True
        self.refresh_view(force=True)

    def clear_stream(self) -> None:
        self.entries.clear()
        self._is_thinking = False
        self._dirty = True
        self.refresh_view(force=True)

    def toggle_collapsible(self, section: str) -> None:
        key = section.lower()
        for entry in self.entries:
            if entry.section == key:
                entry.collapsed = not entry.collapsed
        self._dirty = True
        self.refresh_view(force=True)

    def _on_user_input(self, ev: InputSubmitted) -> None:
        self.entries.append(_StreamEntry(section="user", content=ev.text, streaming=False))
        self._dirty = True
        self.refresh_view()
        self.scroll_end(animate=False)

    def _on_token(self, ev: TokenStream) -> None:
        sec = (ev.section or "answer").lower()
        self._is_thinking = bool(ev.thinking and not ev.done)

        if self.entries and self.entries[-1].section == sec and self.entries[-1].streaming:
            self.entries[-1].content += ev.delta
            if ev.done:
                self.entries[-1].streaming = False
        else:
            if ev.delta or not ev.done:
                self.entries.append(
                    _StreamEntry(
                        section=sec,
                        content=ev.delta,
                        collapsed=(sec in ("socratic", "steelman")),
                        streaming=not ev.done,
                    )
                )

        if len(self.entries) > 40:
            self.entries = self.entries[-40:]
        self._dirty = True
        self.refresh_view()
        self.scroll_end(animate=False)

    def tick_shimmer(self) -> None:
        if self.reduced_motion or (not self._is_thinking and not any(e.streaming for e in self.entries)):
            return
        self._shimmer_idx = (self._shimmer_idx + 1) % 6
        self._dirty = True
        self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        spinner = ["|", "/", "-", "\\", "|", "/"] if self.ascii_mode else ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴"]
        hdr = Text("ARMORY STREAM // ", style=t.muted)
        if self._is_thinking:
            sh = spinner[self._shimmer_idx % len(spinner)]
            hdr.append(f"{sh} THINKING", style=f"bold {t.secondary}")
        else:
            hdr.append("READY", style=f"bold {t.primary}")

        if not self.entries:
            self._content_widget.update(
                Group(
                    hdr,
                    Text("\nAwaiting mission prompt or simulator event stream...", style=t.muted),
                )
            )
            return

        renderables = [hdr]
        cursor = "_" if self.ascii_mode else "▌"
        for entry in self.entries[-18:]:
            sec = entry.section
            tail = f" {cursor}" if (entry.streaming and not self.reduced_motion) else ""
            if sec == "user":
                msg = Text()
                msg.append("\n> ", style=f"bold {t.accent}")
                msg.append(entry.content, style=f"bold {t.text}")
                renderables.append(msg)
            elif sec in ("socratic", "steelman"):
                label = "SOCRATIC CRITIQUE" if sec == "socratic" else "STEELMAN VERIFICATION"
                preview = entry.content.strip().splitlines()[0][:64] if entry.collapsed and entry.content.strip() else entry.content.strip()
                body_text = f"{preview} [...]" if entry.collapsed else (entry.content + tail)
                renderables.append(
                    Panel(
                        Text(body_text, style=t.text),
                        title=f"[{'collapsed' if entry.collapsed else 'open'}] {label}",
                        border_style=t.secondary if sec == "socratic" else t.primary,
                    )
                )
            elif sec == "reasoning":
                renderables.append(
                    Text(f"\n[reasoning] {entry.content.strip()}{tail}", style=t.muted)
                )
            else:
                text_body = entry.content + tail
                if "```" in text_body or "**" in text_body or "# " in text_body:
                    renderables.append(Markdown(text_body))
                else:
                    renderables.append(Text(f"\n{text_body}", style=t.text))

        self._content_widget.update(Group(*renderables))
