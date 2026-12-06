"""
TaskDagView for APEX Armory HUD v2:
Canonical node glyphs (`◆`, `●`, `○`, `✓`, `✗`, `↻`) matching Mission Control layout,
tight 28-col width discipline, and inspectable node drawer.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from rich.console import Group
from rich.table import Table
from rich.text import Text
from textual.events import Key
from textual.widgets import Static

from src.ui.events import EventBus, TaskGraphUpdated
from src.ui.glyphs import (
    CHECK,
    CROSS,
    DIAMOND_FILLED,
    DOT_FILLED,
    DOT_HOLLOW,
    RETRY,
    SHADE_DARK,
    SHADE_LIGHT,
    TREE_LAST,
    TREE_TEE,
    g,
)
from src.ui.theme import get_theme


class TaskDagView(Static):
    """Displays live execution DAG nodes and inspectable details."""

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
        self.inspector_open: bool = False
        self.compact_summary: bool = False
        self._flow_phase: int = 0
        self._dirty: bool = True
        self._unsubs = []
        self.display = False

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
            self.nodes = {int(r["id"]): dict(r) for r in ev.nodes if isinstance(r, dict) and "id" in r}
            self.edges = [(int(a), int(b)) for a, b in ev.edges]
            if self.nodes and self.selected_node_id not in self.nodes:
                self.selected_node_id = sorted(self.nodes.keys())[0]
        elif action == "node_add" and ev.node_id is not None:
            self.nodes[int(ev.node_id)] = {
                "id": int(ev.node_id),
                "description": ev.summary or f"node {ev.node_id}",
                "status": ev.status or "pending",
                "tool": "auto",
            }
        elif action == "node_status" and ev.node_id is not None:
            nid = int(ev.node_id)
            node = self.nodes.setdefault(nid, {"id": nid, "description": f"step {nid}", "tool": "auto"})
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

        if not self.nodes:
            self.display = False
            self.update("")
            return
        self.display = True

        done_cnt = sum(1 for n in self.nodes.values() if str(n.get("status", "")).lower() == "done")
        hdr = Table.grid(expand=True)
        hdr.add_column(ratio=1, no_wrap=True)
        hdr.add_column(justify="right", width=6, no_wrap=True)
        hdr.add_row(Text("TASK DAG", style=t.muted), Text(f"{done_cnt}/{len(self.nodes)}", style=t.text))

        if self.compact_summary:
            self.update(hdr)
            return

        tbl = Table.grid(expand=True)
        tbl.add_column(ratio=1, no_wrap=True)
        tbl.add_column(justify="right", width=5, no_wrap=True)

        ordered = [self.nodes[k] for k in sorted(self.nodes.keys())][:5]
        for idx, node in enumerate(ordered):
            nid = node.get("id")
            st = str(node.get("status", "pending")).lower()
            is_last = idx == len(ordered) - 1
            deps = node.get("deps") or []
            prefix = (g(TREE_LAST if is_last else TREE_TEE, self.ascii_mode) + g(DOT_FILLED if st == "running" else DOT_HOLLOW, self.ascii_mode)) if deps else g(DIAMOND_FILLED, self.ascii_mode)
            col = t.primary if st == "running" else (t.success if st == "done" else (t.danger if st == "failed" else (t.warn if st == "retrying" else t.muted)))

            desc = str(node.get("description", ""))[:13]
            left = Text(no_wrap=True)
            left.append(f"{prefix} ", style=col)
            left.append(desc, style=f"bold {t.text}" if nid == self.selected_node_id else t.text_secondary)

            if st == "done":
                right = Text(g(CHECK, self.ascii_mode), style=t.success)
            elif st == "failed":
                right = Text(g(CROSS, self.ascii_mode), style=t.danger)
            elif st == "retrying":
                right = Text(g(RETRY, self.ascii_mode), style=t.warn)
            elif st == "running":
                bar = g(SHADE_DARK, self.ascii_mode) * 2 + g(SHADE_LIGHT, self.ascii_mode)
                right = Text(bar, style=t.primary)
            else:
                right = Text(g(DOT_HOLLOW, self.ascii_mode), style=t.muted)

            tbl.add_row(left, right)

        rows = [hdr, tbl]
        if self.inspector_open and self.selected_node_id in self.nodes:
            sel = self.nodes[self.selected_node_id]
            out = str(sel.get("output") or sel.get("error") or sel.get("tool", ""))[:24]
            rows.append(Text(f"[{sel['id']}] {out}", style=t.muted, no_wrap=True))

        self.update(Group(*rows))
