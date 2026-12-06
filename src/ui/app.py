"""
APEX Armory HUD Textual Application Shell (`ApexHudApp`).

Pure consumer of `EventBus` events with:
- Responsive 3 breakpoints:
  - >= 140 cols: full 3-column cockpit HUD
  - 100-139 cols: compact 2-column layout
  - < 100 cols: single-pane tabbed mode (1/2/3 tabs)
- Focus cycling (Tab / Shift+Tab), collapse (c), maximize (z / F11)
- Ctrl+P Command Palette, Ctrl+L clear, F1 Help, F2 Theme cycle, F3 Motion toggle
- Double Ctrl+C confirmation quit
- Auto-pause when unfocused or terminal width < 60
- Strict frame cadence (mascot <=30fps, data/clock <=10fps) + >33ms watchdog
"""

from __future__ import annotations

import asyncio
import logging
import os
import time
from typing import Any, Callable, List, Optional

from rich.text import Text
from textual.app import App, ComposeResult
from textual.binding import Binding
from textual.containers import Container, Grid, Horizontal, Vertical
from textual.events import Resize
from textual.widgets import Button, Input, Static

from src.ui.events import (
    AgentStateChanged,
    BootStepEvent,
    CompassProgress,
    ErrorEvent,
    EventBus,
    InputSubmitted,
    McpServerStatus,
    MemoryEvent,
    RecoveredEvent,
    SwarmAgentUpdate,
    TaskGraphUpdated,
    TelemetryTick,
    ToastEvent,
    TokenStream,
)
from src.ui.pixel.engine import SpriteLibrary
from src.ui.theme import build_hud_css, detect_color_mode, get_theme, next_theme_name
from src.ui.widgets.command_palette import CommandPalette, HelpModal
from src.ui.widgets.header_bar import HeaderBar
from src.ui.widgets.input_bar import InputBar
from src.ui.widgets.mascot_panel import MascotPanel

logger = logging.getLogger("apex.ui.app")


class _StubHudPanel(Static):
    """Lightweight placeholder HUD panel replaced progressively by Phase 4/5 widgets."""

    can_focus = True

    def __init__(self, title: str, panel_id: str, theme_name: str = "armory") -> None:
        super().__init__(id=panel_id, classes="hud-panel")
        self.panel_title = title
        self.theme_name = theme_name
        self.lines: List[str] = ["awaiting events..."]

    def on_mount(self) -> None:
        self.refresh_stub()

    def set_theme_name(self, theme_name: str) -> None:
        self.theme_name = theme_name
        self.refresh_stub()

    def append_line(self, line: str, max_lines: int = 12) -> None:
        if self.lines == ["awaiting events..."]:
            self.lines = []
        self.lines.append(line)
        if len(self.lines) > max_lines:
            self.lines = self.lines[-max_lines:]
        self.refresh_stub()

    def clear_lines(self) -> None:
        self.lines = ["cleared."]
        self.refresh_stub()

    def refresh_stub(self) -> None:
        t = get_theme(self.theme_name)
        txt = Text()
        txt.append(f"{self.panel_title}\n", style=f"bold {t.primary}")
        txt.append("\n".join(self.lines), style=t.text)
        self.update(txt)


def _optional_widget(module_path: str, class_name: str):
    try:
        mod = __import__(module_path, fromlist=[class_name])
        return getattr(mod, class_name, None)
    except Exception:
        return None


class ApexHudApp(App[None]):
    """Main Armory HUD cockpit Textual application."""

    BINDINGS = [
        Binding("ctrl+p", "open_palette", "Command Palette", priority=True),
        Binding("ctrl+l", "clear_streams", "Clear Logs", priority=True),
        Binding("ctrl+c", "confirm_quit", "Quit (x2)", priority=True, show=False),
        Binding("f1", "show_help", "Help", priority=True),
        Binding("f2", "cycle_theme", "Theme", priority=True),
        Binding("f3", "toggle_motion", "Motion", priority=True),
        Binding("f11", "toggle_maximize", "Maximize", priority=True),
        Binding("z", "toggle_maximize", "Maximize"),
        Binding("c", "toggle_collapse", "Collapse"),
        Binding("1", "tab_stream", "Stream"),
        Binding("2", "tab_left", "Agent/DAG"),
        Binding("3", "tab_right", "Telemetry"),
        Binding("alt+1", "tab_stream", "Stream", show=False),
        Binding("alt+2", "tab_left", "Agent/DAG", show=False),
        Binding("alt+3", "tab_right", "Telemetry", show=False),
    ]

    def __init__(
        self,
        bus: Optional[EventBus] = None,
        *,
        theme_name: str = "armory",
        no_anim: bool = False,
        ascii_mode: bool = False,
        simulator: bool = False,
        sim_duration: float = 0.0,
        sim_speed: float = 1.0,
        on_user_input: Optional[Callable[[str], Any]] = None,
        skip_boot: bool = False,
    ) -> None:
        super().__init__()
        self.bus = bus or EventBus()
        self.theme_name = theme_name
        self.reduced_motion = bool(no_anim)
        self.ascii_mode = bool(ascii_mode)
        self.color_mode = detect_color_mode(force_ascii=self.ascii_mode)
        self.simulator = simulator
        self.sim_duration = sim_duration
        self.sim_speed = sim_speed
        self.on_user_input = on_user_input
        self.skip_boot = skip_boot

        self.sprites = SpriteLibrary()
        self.layout_mode: str = "full"  # full | compact | narrow
        self.narrow_tab: str = "center"  # center | left | right
        self._maximized_panel_id: Optional[str] = None
        self._paused: bool = False
        self._last_ctrl_c_ts: float = 0.0
        self._sim_task: Optional[asyncio.Task[Any]] = None
        self._mascot_timer = None
        self._slow_timer = None
        self._last_mascot_tick: float = time.monotonic()
        self._unsubs: List[Callable[[], None]] = []

        # Watchdog telemetry (tested in Phase 7 soak benchmark)
        self.max_frame_ms: float = 0.0
        self.slow_frames_count: int = 0
        self.debug_watchdog: bool = os.environ.get("APEX_UI_DEBUG") == "1"

        self.CSS = build_hud_css(get_theme(self.theme_name))

    def check_action(self, action: str, parameters: tuple[object, ...]) -> bool | None:
        # Never steal plain typing keys while Input is focused
        if action in ("toggle_maximize", "toggle_collapse", "tab_stream", "tab_left", "tab_right"):
            if isinstance(self.focused, Input):
                if not (action == "toggle_maximize" and parameters):
                    return False
        return True

    def compose(self) -> ComposeResult:
        # Overlay alerts/toasts (Phase 5 ErrorBanner & ToastCenter if available)
        ErrorBannerCls = _optional_widget("src.ui.widgets.error_banner", "ErrorBanner")
        ToastCenterCls = _optional_widget("src.ui.widgets.toast_center", "ToastCenter")

        yield HeaderBar(
            self.bus,
            sprite_library=self.sprites,
            theme_name=self.theme_name,
            color_mode=self.color_mode,
            reduced_motion=self.reduced_motion,
        )

        if ErrorBannerCls is not None:
            yield ErrorBannerCls(self.bus, theme_name=self.theme_name)

        with Container(id="hud-body"):
            with Horizontal(id="narrow-tabs", classes="narrow-hidden"):
                yield Button("[1] Stream", id="tab-btn-center")
                yield Button("[2] Agent & DAG", id="tab-btn-left")
                yield Button("[3] Telemetry & Swarm", id="tab-btn-right")

            with Grid(id="hud-grid"):
                # Left rail
                with Vertical(id="left-rail", classes="hud-rail"):
                    yield MascotPanel(
                        self.bus,
                        sprite_library=self.sprites,
                        theme_name=self.theme_name,
                        color_mode=self.color_mode,
                        reduced_motion=self.reduced_motion,
                    )
                    DagCls = _optional_widget("src.ui.widgets.task_dag", "TaskDagView")
                    if DagCls is not None:
                        yield DagCls(self.bus, theme_name=self.theme_name, reduced_motion=self.reduced_motion, ascii_mode=self.ascii_mode)
                    else:
                        yield _StubHudPanel("TASK DAG", "task-dag-panel", self.theme_name)

                # Center rail
                with Vertical(id="center-rail", classes="hud-rail"):
                    StreamCls = _optional_widget("src.ui.widgets.reasoning_stream", "ReasoningStream")
                    if StreamCls is not None:
                        yield StreamCls(self.bus, theme_name=self.theme_name, reduced_motion=self.reduced_motion, ascii_mode=self.ascii_mode)
                    else:
                        yield _StubHudPanel("REASONING STREAM", "reasoning-stream-panel", self.theme_name)

                    SandboxCls = _optional_widget("src.ui.widgets.sandbox_log", "SandboxLog")
                    if SandboxCls is not None:
                        yield SandboxCls(self.bus, theme_name=self.theme_name)
                    else:
                        yield _StubHudPanel("TOOL & SANDBOX LOG", "sandbox-log-panel", self.theme_name)

                # Right rail
                with Vertical(id="right-rail", classes="hud-rail"):
                    TelCls = _optional_widget("src.ui.widgets.telemetry_panel", "TelemetryPanel")
                    MemCls = _optional_widget("src.ui.widgets.memory_activity", "MemoryActivity")
                    SwarmCls = _optional_widget("src.ui.widgets.swarm_panel", "SwarmPanel")
                    CompCls = _optional_widget("src.ui.widgets.code_compass_panel", "CodeCompassPanel")
                    McpCls = _optional_widget("src.ui.widgets.mcp_status", "McpStatus")
                    VoiceCls = _optional_widget("src.ui.widgets.voice_waveform", "VoiceWaveform")
                    EvoCls = _optional_widget("src.ui.widgets.evolve_panel", "EvolvePanel")

                    yield TelCls(self.bus, theme_name=self.theme_name, ascii_mode=self.ascii_mode) if TelCls else _StubHudPanel("TELEMETRY", "telemetry-panel", self.theme_name)
                    yield MemCls(self.bus, theme_name=self.theme_name) if MemCls else _StubHudPanel("MEMORY (REDIS/CHROMA)", "memory-panel", self.theme_name)
                    yield SwarmCls(self.bus, sprite_library=self.sprites, theme_name=self.theme_name, color_mode=self.color_mode, reduced_motion=self.reduced_motion) if SwarmCls else _StubHudPanel("SWARM", "swarm-panel", self.theme_name)
                    yield CompCls(self.bus, theme_name=self.theme_name, ascii_mode=self.ascii_mode) if CompCls else _StubHudPanel("CODE COMPASS", "compass-panel", self.theme_name)
                    yield McpCls(self.bus, theme_name=self.theme_name, ascii_mode=self.ascii_mode) if McpCls else _StubHudPanel("MCP SERVERS", "mcp-panel", self.theme_name)
                    yield VoiceCls(self.bus, theme_name=self.theme_name, ascii_mode=self.ascii_mode) if VoiceCls else _StubHudPanel("VOICE", "voice-panel", self.theme_name)
                    if EvoCls is not None:
                        yield EvoCls(self.bus, theme_name=self.theme_name)

        if ToastCenterCls is not None:
            yield ToastCenterCls(self.bus, theme_name=self.theme_name)

        yield InputBar(self.bus, theme_name=self.theme_name, ascii_mode=self.ascii_mode)

    async def on_mount(self) -> None:
        self._apply_breakpoint(self.size.width)
        self._subscribe_shell_events()

        # Mascot <= 24fps (~42ms) & data/clock <= 2Hz (500ms)
        self._mascot_timer = self.set_interval(1.0 / 24.0, self._tick_mascot)
        self._slow_timer = self.set_interval(0.5, self._tick_slow)

        # Optional BootSequence modal (Phase 6)
        BootCls = _optional_widget("src.ui.widgets.boot_sequence", "BootSequence")
        if BootCls is not None and not self.skip_boot and not self.simulator:
            self.push_screen(BootCls(self.bus, theme_name=self.theme_name, reduced_motion=self.reduced_motion))

        if self.simulator:
            self._start_simulator()

        self.query_one(InputBar).focus_input()

    async def on_unmount(self) -> None:
        if self._sim_task is not None and not self._sim_task.done():
            self._sim_task.cancel()
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()

    def _subscribe_shell_events(self) -> None:
        from src.ui.events import ToolCallFinished, ToolCallRequested

        self._unsubs = [
            self.bus.subscribe(InputSubmitted, self._handle_input_submitted),
            self.bus.subscribe(ToolCallRequested, self._handle_tool_approval_request),
            self.bus.subscribe(ToolCallFinished, self._handle_tool_finished_close_modal),
            self.bus.subscribe(TokenStream, self._stub_token),
            self.bus.subscribe(TaskGraphUpdated, self._stub_dag),
            self.bus.subscribe(TelemetryTick, self._stub_telemetry),
            self.bus.subscribe(MemoryEvent, self._stub_memory),
            self.bus.subscribe(SwarmAgentUpdate, self._stub_swarm),
            self.bus.subscribe(CompassProgress, self._stub_compass),
            self.bus.subscribe(McpServerStatus, self._stub_mcp),
        ]

    def _run_watchdog(self, widget_name: str, fn: Callable[[], Any]) -> None:
        t0 = time.perf_counter()
        fn()
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        if elapsed_ms > self.max_frame_ms:
            self.max_frame_ms = elapsed_ms
        if elapsed_ms > 33.0:
            self.slow_frames_count += 1
            if self.debug_watchdog:
                logger.warning("Frame watchdog: %s took %.2fms (>33ms budget)", widget_name, elapsed_ms)

    def _tick_mascot(self) -> None:
        if self._paused or self.reduced_motion:
            return
        now = time.monotonic()
        dt_ms = (now - self._last_mascot_tick) * 1000.0
        self._last_mascot_tick = now
        try:
            mascot = self.query_one(MascotPanel)
            self._run_watchdog("MascotPanel", lambda: mascot.tick_animation(dt_ms))
        except Exception:
            pass

    def _tick_slow(self) -> None:
        try:
            self._run_watchdog("HeaderBar/InputBar", self._tick_slow_inner)
        except Exception:
            pass

    def _tick_slow_inner(self) -> None:
        self.query_one(InputBar).refresh_clock()
        if not self._paused and not self.reduced_motion:
            self.query_one(HeaderBar).tick_logo()
            for method_name in ("tick_flow", "tick_shimmer", "tick_decay", "tick_avatars"):
                for widget in self.query(".hud-panel"):
                    fn = getattr(widget, method_name, None)
                    if callable(fn):
                        fn()

    def _apply_pause_state(self, width: int, blurred: Optional[bool] = None) -> None:
        if blurred is None:
            paused = width < 60
        else:
            paused = blurred or width < 60
        if paused != self._paused:
            self._paused = paused
            try:
                self.query_one(MascotPanel).set_paused(paused)
            except Exception:
                pass

    def on_app_blur(self) -> None:
        self._apply_pause_state(self.size.width, blurred=True)

    def on_app_focus(self) -> None:
        self._apply_pause_state(self.size.width, blurred=False)

    def on_resize(self, event: Resize) -> None:
        self._apply_breakpoint(event.size.width)
        self._apply_pause_state(event.size.width)

    def _apply_breakpoint(self, width: int) -> None:
        try:
            grid = self.query_one("#hud-grid", Grid)
            tabs = self.query_one("#narrow-tabs", Horizontal)
            left = self.query_one("#left-rail", Vertical)
            center = self.query_one("#center-rail", Vertical)
            right = self.query_one("#right-rail", Vertical)
        except Exception:
            return

        grid.remove_class("compact", "narrow")
        if width >= 140:
            self.layout_mode = "full"
            tabs.add_class("narrow-hidden")
            left.styles.display = "block"
            center.styles.display = "block"
            right.styles.display = "block"
        elif width >= 100:
            self.layout_mode = "compact"
            tabs.add_class("narrow-hidden")
            grid.add_class("compact")
            left.styles.display = "block"
            center.styles.display = "block"
            right.styles.display = "none"
        else:
            self.layout_mode = "narrow"
            grid.add_class("narrow")
            tabs.remove_class("narrow-hidden")
            self._apply_narrow_tab()

        try:
            self.query_one(HeaderBar).set_compact(width < 110)
        except Exception:
            pass

    def _apply_narrow_tab(self) -> None:
        if self.layout_mode != "narrow":
            return
        left = self.query_one("#left-rail", Vertical)
        center = self.query_one("#center-rail", Vertical)
        right = self.query_one("#right-rail", Vertical)
        left.styles.display = "block" if self.narrow_tab == "left" else "none"
        center.styles.display = "block" if self.narrow_tab == "center" else "none"
        right.styles.display = "block" if self.narrow_tab == "right" else "none"

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id == "tab-btn-center":
            self.action_tab_stream()
        elif event.button.id == "tab-btn-left":
            self.action_tab_left()
        elif event.button.id == "tab-btn-right":
            self.action_tab_right()

    def action_tab_stream(self) -> None:
        self.narrow_tab = "center"
        self._apply_narrow_tab()

    def action_tab_left(self) -> None:
        self.narrow_tab = "left"
        self._apply_narrow_tab()

    def action_tab_right(self) -> None:
        self.narrow_tab = "right"
        self._apply_narrow_tab()

    def action_show_help(self) -> None:
        self.push_screen(HelpModal(theme_name=self.theme_name))

    def action_cycle_theme(self) -> None:
        self.theme_name = next_theme_name(self.theme_name)
        theme = get_theme(self.theme_name)
        try:
            self.stylesheet.source = {}
            self.stylesheet.add_source(build_hud_css(theme))
            self.refresh_css(animate=False)
        except Exception:
            pass
        for widget in self.query("*"):
            fn = getattr(widget, "set_theme_name", None)
            if callable(fn):
                fn(self.theme_name)
        self.bus.publish_nowait(
            ToastEvent(level="info", title="Theme Updated", message=f"Active palette: {theme.label}")
        )

    def action_toggle_motion(self) -> None:
        self.reduced_motion = not self.reduced_motion
        try:
            self.query_one(MascotPanel).set_reduced_motion(self.reduced_motion)
        except Exception:
            pass
        self.bus.publish_nowait(
            ToastEvent(
                level="info",
                title="Animation Setting",
                message="Reduced motion ON (--no-anim)" if self.reduced_motion else "Animations enabled",
            )
        )

    def action_toggle_collapse(self) -> None:
        focused = self.focused
        if focused is not None and focused.has_class("hud-panel"):
            focused.toggle_class("collapsed")

    def action_toggle_maximize(self) -> None:
        focused = self.focused
        panels = list(self.query(".hud-panel"))
        if self._maximized_panel_id is not None:
            for p in panels:
                p.remove_class("maximized")
                p.styles.display = "block"
            self._maximized_panel_id = None
            self._apply_breakpoint(self.size.width)
            return
        if focused is not None and focused.has_class("hud-panel") and focused.id:
            self._maximized_panel_id = focused.id
            for p in panels:
                if p.id == focused.id:
                    p.add_class("maximized")
                    p.styles.display = "block"
                else:
                    p.styles.display = "none"

    def action_clear_streams(self) -> None:
        for pid in ("reasoning-stream-panel", "sandbox-log-panel"):
            try:
                w = self.query_one(f"#{pid}")
                if hasattr(w, "clear_lines"):
                    w.clear_lines()
                elif hasattr(w, "clear_stream"):
                    w.clear_stream()
            except Exception:
                pass

    def action_confirm_quit(self) -> None:
        now = time.monotonic()
        if (now - self._last_ctrl_c_ts) <= 2.0:
            self.exit()
            return
        self._last_ctrl_c_ts = now
        self.bus.publish_nowait(
            ToastEvent(level="warn", title="Confirm Exit", message="Press Ctrl+C again within 2s to quit.")
        )

    def action_open_palette(self) -> None:
        self.push_screen(CommandPalette(theme_name=self.theme_name), self._on_palette_choice)

    def _on_palette_choice(self, choice: Optional[str]) -> None:
        if not choice:
            return
        if choice == "theme_cycle":
            self.action_cycle_theme()
        elif choice == "toggle_anim":
            self.action_toggle_motion()
        elif choice == "clear_logs":
            self.action_clear_streams()
        elif choice == "replay_sim":
            self._start_simulator(restart=True)
        elif choice == "focus_mascot":
            self.query_one(MascotPanel).focus()
        elif choice == "focus_input":
            self.query_one(InputBar).focus_input()
        elif choice == "focus_dag":
            self._focus_if_exists("task-dag-panel")
        elif choice == "focus_stream":
            self._focus_if_exists("reasoning-stream-panel")
        elif choice.startswith("cmd:"):
            cmd = choice.split(":", 1)[1]
            self.bus.publish_nowait(InputSubmitted(text=cmd, source="palette"))

    def _focus_if_exists(self, widget_id: str) -> None:
        try:
            self.query_one(f"#{widget_id}").focus()
        except Exception:
            pass

    async def _handle_input_submitted(self, ev: InputSubmitted) -> None:
        cmd = ev.text.strip()
        low = cmd.lower()
        if low in ("/quit", "/exit"):
            self.exit()
            return
        if low == "/help":
            self.action_show_help()
            return
        if low == "/theme":
            self.action_cycle_theme()
            return
        if low == "/anim":
            self.action_toggle_motion()
            return
        if low == "/clear":
            self.action_clear_streams()
            return
        if low == "/sim":
            self._start_simulator(restart=True)
            return

        if self.on_user_input is not None:
            res = self.on_user_input(cmd)
            if asyncio.iscoroutine(res):
                asyncio.create_task(res)
            return

        # Simulator / offline echo feedback when no live APEXEngine is attached
        await self.bus.publish(TokenStream(delta=f"\n[USER] {cmd}\n", section="answer"))
        await self.bus.publish(
            ToastEvent(level="info", title="HUD Input", message=f"Queued: {cmd[:32]}")
        )

    async def _handle_tool_approval_request(self, ev: Any) -> None:
        ApprovalCls = _optional_widget("src.ui.widgets.tool_approval", "ToolCallApproval")
        if ApprovalCls is None:
            return
        modal = ApprovalCls(ev, theme_name=self.theme_name)
        self.push_screen(modal, lambda result: self._resolve_modal_approval(ev.request_id, result))

    def _resolve_modal_approval(self, request_id: str, result: Any) -> None:
        if result is None:
            self.bus.resolve_approval(request_id, "deny")
        elif isinstance(result, tuple):
            dec, edited = result
            self.bus.resolve_approval(request_id, dec, edited_command=edited)
        else:
            self.bus.resolve_approval(request_id, str(result))

    def _handle_tool_finished_close_modal(self, ev: Any) -> None:
        try:
            screen = self.screen
            if getattr(getattr(screen, "event", None), "request_id", None) == ev.request_id:
                safe_fn = getattr(screen, "_safe_dismiss", None)
                if callable(safe_fn):
                    safe_fn("allow" if ev.success else "deny")
        except Exception:
            pass

    def _start_simulator(self, restart: bool = False) -> None:
        if self._sim_task is not None and not self._sim_task.done():
            if not restart:
                return
            self._sim_task.cancel()
        from src.ui.dev.simulator import run_demo_scenario

        self._sim_task = asyncio.create_task(
            run_demo_scenario(
                self.bus,
                duration_sec=self.sim_duration,
                speed=self.sim_speed,
                loop_forever=(self.sim_duration <= 0),
                auto_approve_modals=False,
            )
        )

    # Fallback event forwarders for Phase 3 stub panels
    def _update_stub(self, pid: str, line: str) -> None:
        try:
            w = self.query_one(f"#{pid}")
            if isinstance(w, _StubHudPanel):
                w.append_line(line)
        except Exception:
            pass

    def _stub_token(self, ev: TokenStream) -> None:
        self._update_stub("reasoning-stream-panel", f"[{ev.section}] {ev.delta.strip()}")

    def _stub_dag(self, ev: TaskGraphUpdated) -> None:
        self._update_stub("task-dag-panel", f"{ev.action}: node={ev.node_id} {ev.status or ev.summary}")

    def _stub_telemetry(self, ev: TelemetryTick) -> None:
        self._update_stub("telemetry-panel", f"CPU {ev.cpu_percent:.0f}% RAM {ev.ram_percent:.0f}% ${ev.session_usd:.4f}")

    def _stub_memory(self, ev: MemoryEvent) -> None:
        self._update_stub("memory-panel", f"{ev.backend} {ev.operation} ({ev.latency_ms:.1f}ms)")

    def _stub_swarm(self, ev: SwarmAgentUpdate) -> None:
        self._update_stub("swarm-panel", f"{ev.agent_name} [{ev.status}] {int(ev.progress*100)}%")

    def _stub_compass(self, ev: CompassProgress) -> None:
        self._update_stub("compass-panel", f"{ev.status}: {ev.files_indexed}/{ev.total_files}")

    def _stub_mcp(self, ev: McpServerStatus) -> None:
        self._update_stub("mcp-panel", f"{ev.server}: {ev.status}")


async def run_tui(
    *,
    bus: Optional[EventBus] = None,
    simulator: bool = False,
    no_anim: bool = False,
    ascii_mode: bool = False,
    sim_duration: float = 0.0,
    sim_speed: float = 1.0,
    on_user_input: Optional[Callable[[str], Any]] = None,
    skip_boot: bool = False,
) -> None:
    """Async entrypoint to launch `ApexHudApp` cleanly inside an asyncio loop."""
    app = ApexHudApp(
        bus=bus,
        no_anim=no_anim,
        ascii_mode=ascii_mode,
        simulator=simulator,
        sim_duration=sim_duration,
        sim_speed=sim_speed,
        on_user_input=on_user_input,
        skip_boot=skip_boot,
    )
    await app.run_async()
