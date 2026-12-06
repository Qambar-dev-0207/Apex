"""
TaskDagView: live TaskGroup DAG renderer with directional flow edges & node inspector drawer.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from rich.console import Group
from rich.text import Text
from textual.events import Key
from textual.widgets import Static

from src.ui.events import EventBus, TaskGraphUpdated
from src.ui.theme import get_theme


class TaskDagView(Static):
    """Displays live execution DAG nodes, flowing edges, and an inspectable node drawer."""

    can_focus = True

    def __init__(
        self,
        bus: EventBus,
        *,
        theme_name: str = "armory",
        reduced_motion: bool = False,
        ascii_mode: bool = False,
    ) -> None:
        super().__init__(id="task-dag-panel", classes="hud-panel")
        self.bus = bus
        self.theme_name = theme_name
        self.reduced_motion = reduced_motion
        self.ascii_mode = ascii_mode
        self.summary: str = ""
        self.nodes: Dict[int, Dict[str, Any]] = {}
        self.edges: List[Tuple[int, int]] = []
        self.selected_node_id: Optional[int] = None
        self.inspector_open: bool = True
        self._flow_phase: int = 0
        self._dirty: bool = True
        self._unsubs = []

    def on_mount(self) -> None:
        self._unsubs = [self.bus.subscribe(TaskGraphUpdated, self._on_dag)]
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

    def _on_dag(self, ev: TaskGraphUpdated) -> None:
        action = ev.action.lower()
        if action == "clear":
            self.nodes.clear()
            self.edges.clear()
            self.summary = ""
            self.selected_node_id = None
        elif action == "replace":
            self.summary = ev.summary
            self.nodes = {}
            for raw in ev.nodes:
                if isinstance(raw, dict) and "id" in raw:
                    nid = int(raw["id"])
                    self.nodes[nid] = dict(raw)
            self.edges = [(int(a), int(b)) for a, b in ev.edges]
            if self.nodes and self.selected_node_id not in self.nodes:
                self.selected_node_id = sorted(self.nodes.keys())[0]
        elif action == "node_add" and ev.node_id is not None:
            self.nodes[int(ev.node_id)] = {
                "id": int(ev.node_id),
                "description": ev.summary or f"Node {ev.node_id}",
                "status": ev.status or "pending",
                "tool": "auto",
            }
        elif action == "node_status" and ev.node_id is not None:
            nid = int(ev.node_id)
            node = self.nodes.setdefault(nid, {"id": nid, "description": f"Step {nid}", "tool": "auto"})
            if ev.status:
                node["status"] = ev.status
            if ev.output is not None:
                node["output"] = ev.output
            if ev.error is not None:
                node["error"] = ev.error
            self.selected_node_id = nid
        elif action == "edge_add":
            for pair in ev.edges:
                edge = (int(pair[0]), int(pair[1]))
                if edge not in self.edges:
                    self.edges.append(edge)

        self._dirty = True
        self.refresh_view()

    def on_key(self, event: Key) -> None:
        if not self.has_focus or not self.nodes:
            return
        ids = sorted(self.nodes.keys())
        cur = ids.index(self.selected_node_id) if self.selected_node_id in ids else 0
        if event.key == "down":
            self.selected_node_id = ids[(cur + 1) % len(ids)]
            self._dirty = True
            self.refresh_view()
            event.prevent_default()
        elif event.key == "up":
            self.selected_node_id = ids[(cur - 1) % len(ids)]
            self._dirty = True
            self.refresh_view()
            event.prevent_default()
        elif event.key == "enter":
            self.inspector_open = not self.inspector_open
            self._dirty = True
            self.refresh_view()
            event.prevent_default()

    def tick_flow(self) -> None:
        if self.reduced_motion or not any(n.get("status") == "running" for n in self.nodes.values()):
            return
        self._flow_phase = (self._flow_phase + 1) % 3
        self._dirty = True
        self.refresh_view()

    def refresh_view(self, force: bool = False) -> None:
        if not self._dirty and not force:
            return
        self._dirty = False
        t = get_theme(self.theme_name)

        hdr = Text("TASK DAG // ", style=t.muted)
        hdr.append(f"{len(self.nodes)} NODES", style=f"bold {t.primary if self.nodes else t.muted}")
        if self.summary:
            hdr.append(f"\n{self.summary[:34]}", style=t.muted)

        if not self.nodes:
            self.update(Group(hdr, Text("no active task graph", style=t.muted)))
            return

        status_icons = {
            "pending": ("o" if self.ascii_mode else "○", t.muted),
            "running": ("*" if self.ascii_mode else "◉", t.primary),
            "retrying": ("~" if self.ascii_mode else "↻", t.accent),
            "done": ("+" if self.ascii_mode else "✓", t.success),
            "failed": ("x" if self.ascii_mode else "✗", t.danger),
            "rolled-back": ("<" if self.ascii_mode else "↺", t.accent),
        }
        flow_arrows = (">  ", "-> ", "-->") if self.ascii_mode else ("▶  ", "─▶ ", "──▶")
        branch = "|-- " if self.ascii_mode else "├─ "

        rows = [hdr]
        ordered = [self.nodes[k] for k in sorted(self.nodes.keys())]
        for node in ordered[:8]:
            nid = node.get("id")
            st = str(node.get("status", "pending")).lower()
            glyph, col = status_icons.get(st, ("?", t.text))
            selected = nid == self.selected_node_id
            deps = node.get("deps") or []
            arrow = flow_arrows[self._flow_phase] if (st == "running" and not self.reduced_motion) else ("-> " if self.ascii_mode else "── ")

            line = Text()
            line.append(branch if deps else "", style=t.muted)
            line.append(f"{glyph} ", style=f"bold {col}")
            prefix = f"[{nid}] "
            line.append(prefix, style=f"bold reverse {t.primary}" if selected else f"bold {t.text}")
            desc = str(node.get("description", ""))[:22]
            line.append(desc, style=col if st in ("running", "failed") else t.text)
            if st == "running":
                line.append(f" {arrow}", style=f"bold {t.primary}")
            rows.append(line)

        if self.inspector_open and self.selected_node_id in self.nodes:
            sel = self.nodes[self.selected_node_id]
            insp = Text()
            insp.append(f"\nNODE {sel['id']} // ", style=t.muted)
            insp.append(str(sel.get("tool", "auto")).upper(), style=f"bold {t.accent}")
            if sel.get("output"):
                insp.append(f"\nout: {str(sel['output'])[:36]}", style=t.success)
            if sel.get("error"):
                insp.append(f"\nerr: {str(sel['error'])[:36]}", style=t.danger)
            rows.append(insp)

        self.update(Group(*rows))
