"""
APEX Armory HUD v2 Textual Application Shell (`ApexHudApp`).

Mission Control layout:
- Alt-screen full-screen Textual app owning every terminal cell
- >= 140 cols: 3-column HUD (Mascot FULL + LayerGrid | Conversation | Right Ops Rail)
- 100-139 cols: 2-column compact HUD (Mascot MINI + LayerGrid | Tabbed Stream / Right Rail)
- < 100 cols: Single-pane tabbed layout
- Time-based AnimationGovernor (ULTRA / HIGH / LOW / OFF), F3 override, F12 DebugPane
- Focus-tracking mascot eyes, modal dimming, error red-flash, exit normal-buffer transcript.
"""

from __future__ import annotations

import asyncio
import logging
import os
import time
from typing import Any, Callable, List, Optional

from textual.app import App, ComposeResult
from textual.binding import Binding
from textual.containers import Container, Grid, Horizontal, Vertical
from textual.events import Resize
from textual.widgets import Button, Input

from src.ui.events import (
    DebugLogEvent,
    ErrorEvent,
    EventBus,
    InputSubmitted,
    TelemetryTick,
    ToastEvent,
    TokenStream,
    ToolCallFinished,
    ToolCallRequested,
)
from src.ui.governor import AnimationGovernor
from src.ui.pixel.engine import SpriteLibrary
from src.ui.theme import build_hud_css, detect_color_mode, get_theme, next_theme_name
from src.ui.widgets.code_compass_panel import CodeCompassPanel
from src.ui.widgets.command_palette import CommandPalette, HelpModal
from src.ui.widgets.debug_pane import DebugPane
from src.ui.widgets.error_banner import ErrorBanner
from src.ui.widgets.evolve_panel import EvolvePanel
from src.ui.widgets.header_bar import HeaderBar
from src.ui.widgets.input_bar import InputBar
from src.ui.widgets.layer_grid import LayerGrid
from src.ui.widgets.mascot_panel import MascotPanel
from src.ui.widgets.mcp_status import McpStatus
from src.ui.widgets.memory_activity import MemoryActivity
from src.ui.widgets.reasoning_stream import ReasoningStream
from src.ui.widgets.swarm_panel import SwarmPanel
from src.ui.widgets.task_dag import TaskDagView
from src.ui.widgets.telemetry_panel import TelemetryPanel
from src.ui.widgets.toast_center import ToastCenter
from src.ui.widgets.voice_waveform import VoiceWaveform

logger = logging.getLogger("apex.ui.app")


class ApexHudApp(App[None]):
    """Main Mission Control Armory HUD v2 Textual application."""

    BINDINGS = [
        Binding("ctrl+p", "open_palette", "Command Palette", priority=True),
        Binding("ctrl+l", "clear_streams", "Clear Logs", priority=True),
        Binding("ctrl+c", "confirm_quit", "Quit (x2)", priority=True, show=False),
        Binding("f1", "show_help", "Help", priority=True),
        Binding("f2", "cycle_theme", "Theme", priority=True),
        Binding("f3", "cycle_governor", "Anim Tier", priority=True),
        Binding("f11", "toggle_maximize", "Maximize", priority=True),
        Binding("f12", "toggle_debug", "Debug Log", priority=True),
        Binding("z", "toggle_maximize", "Maximize"),
        Binding("c", "toggle_collapse", "Collapse"),
        Binding("alt+1", "alt_tab_stream", "Stream", show=False, priority=True),
        Binding("alt+2", "alt_tab_left", "Agent", show=False, priority=True),
        Binding("alt+3", "alt_tab_right", "Ops", show=False, priority=True),
        Binding("1", "tab_stream", "Stream"),
        Binding("2", "tab_left", "Agent"),
        Binding("3", "tab_right", "Ops"),
    ]

    def __init__(
        self,
        bus: Optional[EventBus] = None,
        *,
        theme_name: str = "armory",
        no_anim: bool = False,
        ascii_mode: bool = False,
        debug_mode: bool = False,
        simulator: bool = False,
        sim_duration: float = 0.0,
        sim_speed: float = 1.0,
        on_user_input: Optional[Callable[[str], Any]] = None,
        skip_boot: bool = False,
        force_full_boot: bool = False,
        workspace: Optional[str] = None,
    ) -> None:
        super().__init__()
        self.bus = bus or EventBus()
        self.theme_name = theme_name
        self.ascii_mode = bool(ascii_mode)
        self.debug_mode = bool(debug_mode)
        self.color_mode = detect_color_mode(force_ascii=self.ascii_mode)
        self.simulator = simulator
        self.sim_duration = sim_duration
        self.sim_speed = sim_speed
        self.on_user_input = on_user_input
        self.skip_boot = skip_boot
        self.force_full_boot = force_full_boot
        self.workspace = workspace

        self.governor = AnimationGovernor(initial_tier="OFF" if no_anim else "HIGH")
        if no_anim:
            self.governor.manual_override = True

        self.sprites = SpriteLibrary()
        self.layout_mode: str = "full"  # full | compact | narrow
        self.active_tab: str = "center"  # center | left | right
        self._maximized_panel_id: Optional[str] = None
        self._paused: bool = False
        self._last_ctrl_c_ts: float = 0.0
        self._sim_task: Optional[asyncio.Task[Any]] = None
        self._anim_timer = None
        self._slow_timer = None
        self._last_anim_tier: str = self.governor.tier
        self._last_anim_ts: float = time.monotonic()
        self._unsubs: List[Callable[[], None]] = []

        self.max_frame_ms: float = 0.0
        self.slow_frames_count: int = 0
        self.exit_transcript: str = ""
        self._error_flash_ticks: int = 0

        self.CSS = build_hud_css(get_theme(self.theme_name))

    @property
    def reduced_motion(self) -> bool:
        return self.governor.tier == "OFF"

    def check_action(self, action: str, parameters: tuple[object, ...]) -> bool | None:
        if action in ("toggle_maximize", "toggle_collapse", "tab_stream", "tab_left", "tab_right"):
            if isinstance(self.focused, Input):
                if not (action == "toggle_maximize" and parameters):
                    return False
        return True

    def compose(self) -> ComposeResult:
        rm = self.reduced_motion
        yield HeaderBar(
            self.bus,
            sprite_library=self.sprites,
            theme_name=self.theme_name,
            color_mode=self.color_mode,
            reduced_motion=rm,
            workspace=self.workspace,
        )
        yield ErrorBanner(self.bus, theme_name=self.theme_name)

        with Container(id="hud-body"):
            with Horizontal(id="narrow-tabs", classes="narrow-hidden"):
                yield Button("[1] Stream", id="tab-btn-center")
                yield Button("[2] Mascot/Layers", id="tab-btn-left")
                yield Button("[3] Telemetry/Ops", id="tab-btn-right")

            with Grid(id="hud-grid"):
                with Vertical(id="left-rail", classes="hud-rail"):
                    yield MascotPanel(
                        self.bus,
                        sprite_library=self.sprites,
                        theme_name=self.theme_name,
                        color_mode=self.color_mode,
                        reduced_motion=rm,
                    )
                    yield LayerGrid(
                        self.bus,
                        theme_name=self.theme_name,
                        ascii_mode=self.ascii_mode,
                        reduced_motion=rm,
                    )

                with Vertical(id="center-rail", classes="hud-rail"):
                    yield ReasoningStream(
                        self.bus,
                        theme_name=self.theme_name,
                        reduced_motion=rm,
                        ascii_mode=self.ascii_mode,
                    )

                with Vertical(id="right-rail", classes="hud-rail"):
                    yield TaskDagView(self.bus, theme_name=self.theme_name, reduced_motion=rm, ascii_mode=self.ascii_mode)
                    yield TelemetryPanel(self.bus, theme_name=self.theme_name, ascii_mode=self.ascii_mode)
                    yield SwarmPanel(self.bus, sprite_library=self.sprites, theme_name=self.theme_name, color_mode=self.color_mode, reduced_motion=rm)
                    yield MemoryActivity(self.bus, theme_name=self.theme_name, ascii_mode=self.ascii_mode)
                    yield CodeCompassPanel(self.bus, theme_name=self.theme_name, ascii_mode=self.ascii_mode)
                    yield McpStatus(self.bus, theme_name=self.theme_name, ascii_mode=self.ascii_mode)
                    yield VoiceWaveform(self.bus, theme_name=self.theme_name, ascii_mode=self.ascii_mode)
                    yield EvolvePanel(self.bus, theme_name=self.theme_name)

        yield ToastCenter(self.bus, theme_name=self.theme_name)
        yield DebugPane(self.bus, theme_name=self.theme_name, start_open=self.debug_mode)
        yield InputBar(
            self.bus,
            theme_name=self.theme_name,
            ascii_mode=self.ascii_mode,
            governor_tier=self.governor.tier,
            debug_enabled=self.debug_mode,
        )

    async def on_mount(self) -> None:
        self._apply_breakpoint(self.size.width)
        self._subscribe_shell_events()
        self._schedule_anim_timer()
        self._slow_timer = self.set_interval(0.5, self._tick_slow)

        if not self.skip_boot and not self.simulator:
            from src.ui.widgets.boot_sequence import BootSequence

            self.push_screen(
                BootSequence(
                    self.bus,
                    sprite_library=self.sprites,
                    theme_name=self.theme_name,
                    color_mode=self.color_mode,
                    reduced_motion=self.reduced_motion,
                    allow_dust=self.governor.allow_dust,
                    force_full=self.force_full_boot,
                )
            )

        if self.simulator:
            self._start_simulator()

        self.query_one(InputBar).focus_input()

    async def on_unmount(self) -> None:
        try:
            self.exit_transcript = self.query_one(ReasoningStream).export_transcript_text()
        except Exception:
            pass
        if self._sim_task is not None and not self._sim_task.done():
            self._sim_task.cancel()
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()

    def _subscribe_shell_events(self) -> None:
        self._unsubs = [
            self.bus.subscribe(InputSubmitted, self._handle_input_submitted),
            self.bus.subscribe(ToolCallRequested, self._handle_tool_approval_request),
            self.bus.subscribe(ToolCallFinished, self._handle_tool_finished_close_modal),
            self.bus.subscribe(TelemetryTick, self._on_telemetry_for_governor),
            self.bus.subscribe(ErrorEvent, self._on_error_flash),
            self.bus.subscribe(DebugLogEvent, self._on_debug_count),
        ]

    def _on_telemetry_for_governor(self, ev: TelemetryTick) -> None:
        prev_tier = self.governor.tier
        new_tier = self.governor.record_telemetry(ev.cpu_percent, ev.ram_percent)
        if new_tier != prev_tier:
            self._apply_governor_tier()

    def _on_error_flash(self, _ev: ErrorEvent) -> None:
        self._error_flash_ticks = 4
        t = get_theme(self.theme_name)
        self.screen.styles.border = ("solid", t.danger)

    def _on_debug_count(self, _ev: DebugLogEvent) -> None:
        try:
            dbg = self.query_one(DebugPane)
            self.query_one(InputBar).set_debug_count(len(dbg.entries))
        except Exception:
            pass

    def _schedule_anim_timer(self) -> None:
        if self._anim_timer is not None:
            self._anim_timer.stop()
            self._anim_timer = None
        if self.governor.tier != "OFF":
            self._anim_timer = self.set_interval(self.governor.interval_sec, self._tick_animation)

    def _apply_governor_tier(self) -> None:
        tier = self.governor.tier
        rm = tier == "OFF"
        if tier != self._last_anim_tier:
            self._last_anim_tier = tier
            self._schedule_anim_timer()
            for widget in self.query("*"):
                fn = getattr(widget, "set_reduced_motion", None)
                if callable(fn):
                    fn(rm)
            try:
                self.query_one(InputBar).set_governor_tier(tier)
            except Exception:
                pass

    def _run_watchdog(self, fn: Callable[[], Any]) -> None:
        t0 = time.perf_counter()
        fn()
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        if elapsed_ms > self.max_frame_ms:
            self.max_frame_ms = elapsed_ms
        if elapsed_ms > 33.0:
            self.slow_frames_count += 1
            if self.debug_mode:
                self.bus.publish_nowait(
                    DebugLogEvent(level="WARN", message=f"Frame took {elapsed_ms:.1f}ms (>33ms)", source="watchdog")
                )
        prev = self.governor.tier
        if self.governor.record_frame(elapsed_ms) != prev:
            self._apply_governor_tier()

    def _tick_animation(self) -> None:
        if self._paused or self.reduced_motion:
            return
        now = time.monotonic()
        dt_ms = (now - self._last_anim_ts) * 1000.0
        self._last_anim_ts = now
        self._run_watchdog(lambda: self._tick_anim_inner(now, dt_ms))

    def _tick_anim_inner(self, now: float, dt_ms: float) -> None:
        if not self.is_running or len(self.screen_stack) > 1:
            return
        try:
            self.query_one(MascotPanel).tick_animation(dt_ms)
            self.query_one(ReasoningStream).tick_motion(now)
            self.query_one(LayerGrid).tick_decay(now)
            self.query_one(InputBar).tick_motion(now)
            self.query_one(HeaderBar).tick_time_and_odometer(now)
        except Exception:
            return

        # Two-pulse red screen-edge flash on ErrorEvent
        if self._error_flash_ticks > 0:
            self._error_flash_ticks -= 1
            t = get_theme(self.theme_name)
            if self._error_flash_ticks == 0 or self._error_flash_ticks % 2 == 0:
                self.screen.styles.border = ("solid", t.border)
            else:
                self.screen.styles.border = ("solid", t.danger)

    def _tick_slow(self) -> None:
        if self._paused or not self.is_running or len(self.screen_stack) > 1:
            return
        now = time.monotonic()
        try:
            self.query_one(HeaderBar).tick_time_and_odometer(now)
            self.query_one(InputBar).refresh_footer()
            self._update_mascot_eye_tracking()
            if not self.reduced_motion:
                self.query_one(MemoryActivity).tick_decay()
                self.query_one(TaskDagView).tick_flow()
                self.query_one(SwarmPanel).tick_avatars()
        except Exception:
            pass

    def _update_mascot_eye_tracking(self) -> None:
        focused = self.focused
        if focused is None:
            look = "center"
        else:
            fid = focused.id or ""
            ancestors = {a.id for a in focused.ancestors if getattr(a, "id", None)}
            if "input-bar" in ancestors or fid == "hud-input":
                look = "down"
            elif "left-rail" in ancestors or fid in ("mascot-panel", "layer-grid-panel"):
                look = "left"
            elif "right-rail" in ancestors:
                look = "right"
            else:
                look = "center"
        self.query_one(MascotPanel).set_focus_direction(look)

    def _apply_pause_state(self, width: int, blurred: Optional[bool] = None) -> None:
        paused = width < 60 if blurred is None else (blurred or width < 60)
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
            mascot = self.query_one(MascotPanel)
            header = self.query_one(HeaderBar)
        except Exception:
            return

        header.set_width(width)
        grid.remove_class("compact", "narrow")
        if width >= 140:
            self.layout_mode = "full"
            tabs.add_class("narrow-hidden")
            mascot.set_mini_mode(False)
            left.styles.display = "block"
            center.styles.display = "block"
            right.styles.display = "block"
        elif width >= 100:
            self.layout_mode = "compact"
            tabs.remove_class("narrow-hidden")
            grid.add_class("compact")
            mascot.set_mini_mode(True)
            left.styles.display = "block"
            # Right rail becomes toggleable tab alongside center stream
            if self.active_tab == "right":
                center.styles.display = "none"
                right.styles.display = "block"
                grid.styles.grid_columns = "22 1fr"
            else:
                center.styles.display = "block"
                right.styles.display = "none"
        else:
            self.layout_mode = "narrow"
            grid.add_class("narrow")
            tabs.remove_class("narrow-hidden")
            mascot.set_mini_mode(True)
            self._apply_tab_visibility()

    def _apply_tab_visibility(self) -> None:
        left = self.query_one("#left-rail", Vertical)
        center = self.query_one("#center-rail", Vertical)
        right = self.query_one("#right-rail", Vertical)
        if self.layout_mode == "compact":
            left.styles.display = "block"
            center.styles.display = "none" if self.active_tab == "right" else "block"
            right.styles.display = "block" if self.active_tab == "right" else "none"
        elif self.layout_mode == "narrow":
            left.styles.display = "block" if self.active_tab == "left" else "none"
            center.styles.display = "block" if self.active_tab == "center" else "none"
            right.styles.display = "block" if self.active_tab == "right" else "none"

    def on_button_pressed(self, event: Button.Pressed) -> None:
        if event.button.id == "tab-btn-center":
            self.action_tab_stream()
        elif event.button.id == "tab-btn-left":
            self.action_tab_left()
        elif event.button.id == "tab-btn-right":
            self.action_tab_right()

    def action_tab_stream(self) -> None:
        self.active_tab = "center"
        self._apply_tab_visibility()

    def action_tab_left(self) -> None:
        self.active_tab = "left"
        self._apply_tab_visibility()

    def action_tab_right(self) -> None:
        self.active_tab = "right"
        self._apply_tab_visibility()

    def action_alt_tab_stream(self) -> None:
        self.action_tab_stream()

    def action_alt_tab_left(self) -> None:
        self.action_tab_left()

    def action_alt_tab_right(self) -> None:
        self.action_tab_right()

    def action_show_help(self) -> None:
        self.push_screen(HelpModal(theme_name=self.theme_name))

    def action_toggle_debug(self) -> None:
        self.query_one(DebugPane).toggle_class("open")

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
            ToastEvent(level="info", title="Theme Updated", message=theme.label)
        )

    def action_cycle_governor(self) -> None:
        new_tier = self.governor.cycle_override()
        self._apply_governor_tier()
        self.bus.publish_nowait(
            ToastEvent(level="info", title="Animation Governor", message=f"Tier -> {new_tier} ({int(self.governor.target_fps)} fps)")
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
        try:
            self.query_one(ReasoningStream).clear_stream()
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
            self.action_cycle_governor()
        elif choice == "clear_logs":
            self.action_clear_streams()
        elif choice == "replay_sim":
            self._start_simulator(restart=True)
        elif choice == "focus_mascot":
            self.query_one(MascotPanel).focus()
        elif choice == "focus_input":
            self.query_one(InputBar).focus_input()
        elif choice == "focus_dag":
            self.query_one(TaskDagView).focus()
        elif choice == "focus_stream":
            self.query_one(ReasoningStream).focus()
        elif choice.startswith("cmd:"):
            cmd = choice.split(":", 1)[1]
            self.bus.publish_nowait(InputSubmitted(text=cmd, source="palette"))

    async def _handle_input_submitted(self, ev: InputSubmitted) -> None:
        cmd = ev.text.strip()
        low = cmd.lower()
        if low in ("/quit", "/exit"):
            try:
                self.exit_transcript = self.query_one(ReasoningStream).export_transcript_text()
            except Exception:
                pass
            self.exit()
            return
        if low == "/help":
            self.action_show_help()
            return
        if low == "/theme":
            self.action_cycle_theme()
            return
        if low == "/anim":
            self.action_cycle_governor()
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

        # Simulator offline response (no fake [DEBUG] print!)
        await self.bus.publish(
            TokenStream(delta=f"Acknowledged: {cmd}", done=True, section="answer", model="Simulator")
        )

    async def _handle_tool_approval_request(self, ev: ToolCallRequested) -> None:
        from src.ui.widgets.tool_approval import ToolCallApproval

        modal = ToolCallApproval(ev, theme_name=self.theme_name)
        self.push_screen(modal, lambda result: self._resolve_modal_approval(ev.request_id, result))

    def _resolve_modal_approval(self, request_id: str, result: Any) -> None:
        if result is None:
            self.bus.resolve_approval(request_id, "deny")
        elif isinstance(result, tuple):
            dec, edited = result
            self.bus.resolve_approval(request_id, dec, edited_command=edited)
        else:
            self.bus.resolve_approval(request_id, str(result))

    def _handle_tool_finished_close_modal(self, ev: ToolCallFinished) -> None:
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


async def run_tui(
    *,
    bus: Optional[EventBus] = None,
    simulator: bool = False,
    no_anim: bool = False,
    ascii_mode: bool = False,
    debug_mode: bool = False,
    sim_duration: float = 0.0,
    sim_speed: float = 1.0,
    on_user_input: Optional[Callable[[str], Any]] = None,
    skip_boot: bool = False,
    force_full_boot: bool = False,
) -> str:
    """Run `ApexHudApp` on the alternate screen and return the clean normal-buffer transcript."""
    app = ApexHudApp(
        bus=bus,
        no_anim=no_anim,
        ascii_mode=ascii_mode,
        debug_mode=debug_mode,
        simulator=simulator,
        sim_duration=sim_duration,
        sim_speed=sim_speed,
        on_user_input=on_user_input,
        skip_boot=skip_boot,
        force_full_boot=force_full_boot,
    )
    await app.run_async()
    return app.exit_transcript
