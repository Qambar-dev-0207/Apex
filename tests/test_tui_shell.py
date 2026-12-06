"""Phase 3 verification: ApexHudApp layout shell, breakpoints, keybindings, and modals."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.ui.app import ApexHudApp
from src.ui.events import AgentStateChanged, EventBus
from src.ui.widgets.command_palette import CommandPalette, HelpModal


@pytest.mark.asyncio
async def test_shell_breakpoints_and_auto_pause():
    bus = EventBus()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, start_in_work=True)
    async with app.run_test(size=(160, 48)) as pilot:
        await pilot.pause()
        assert app.layout_mode == "full"
        assert app._paused is False

        await bus.publish(AgentStateChanged(state="coding", previous_state="focus", message="editing"))
        await pilot.pause()

        # Resize to compact (100-139) -> right rail becomes tabs
        await pilot.resize_terminal(118, 40)
        await pilot.pause()
        assert app.layout_mode == "compact"
        assert app._paused is False
        await pilot.press("alt+3")
        await pilot.pause()
        assert app.active_tab == "right"

        # Resize to narrow (<100) -> single pane tabs
        await pilot.resize_terminal(84, 34)
        await pilot.pause()
        assert app.layout_mode == "narrow"
        await pilot.click("#tab-btn-left")
        await pilot.pause()
        assert app.active_tab == "left"
        await pilot.press("alt+3")
        await pilot.pause()
        assert app.active_tab == "right"

        # Resize <60 pauses animations automatically
        await pilot.resize_terminal(52, 24)
        await pilot.pause()
        assert app._paused is True


@pytest.mark.asyncio
async def test_shell_keybindings_theme_motion_palette_help_and_ctrl_c():
    bus = EventBus()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True)
    async with app.run_test(size=(150, 44)) as pilot:
        await pilot.pause()

        # F2 cycles themes
        assert app.theme_name == "armory"
        await pilot.press("f2")
        await pilot.pause()
        assert app.theme_name == "high-contrast"

        # F3 cycles governor tier: HIGH -> ULTRA -> LOW -> OFF
        assert app.governor.tier == "HIGH"
        await pilot.press("f3")
        await pilot.pause()
        assert app.governor.tier == "ULTRA"
        await pilot.press("f3")
        await pilot.pause()
        assert app.governor.tier == "LOW"
        await pilot.press("f3")
        await pilot.pause()
        assert app.governor.tier == "OFF"
        assert app.reduced_motion is True

        # F1 opens HelpModal and Escape closes it
        await pilot.press("f1")
        await pilot.pause()
        assert isinstance(app.screen, HelpModal)
        await pilot.press("escape")
        await pilot.pause()
        assert not isinstance(app.screen, HelpModal)

        # Ctrl+P opens CommandPalette and Escape closes it
        await pilot.press("ctrl+p")
        await pilot.pause()
        assert isinstance(app.screen, CommandPalette)
        await pilot.press("escape")
        await pilot.pause()

        # Single Ctrl+C warns but does not exit; second Ctrl+C exits cleanly
        await pilot.press("ctrl+c")
        await pilot.pause()
        assert app.is_running
        await pilot.press("ctrl+c")
        await pilot.pause()
