"""
Deterministic SVG screenshot & HTML boot filmstrip generator for APEX Armory HUD v2.

Usage:
    python -m src.ui.dev.filmstrip boot
    python -m src.ui.dev.filmstrip all
"""

from __future__ import annotations

import argparse
import asyncio
import datetime
from pathlib import Path
from typing import Awaitable, Callable, List, Tuple
from unittest.mock import patch

from src.ui.app import ApexHudApp
from src.ui.events import (
    AgentStateChanged,
    BootStepEvent,
    CompassProgress,
    ErrorEvent,
    EventBus,
    McpServerStatus,
    MemoryEvent,
    RecoveredEvent,
    RouterSwitchEvent,
    SwarmAgentUpdate,
    TaskGraphUpdated,
    TelemetryTick,
    TokenStream,
    ToolCallRequested,
)
from src.ui.widgets.boot_sequence import BootSequence

OUT_DIR = Path("docs/tui/screenshots")
FILMSTRIP_HTML = Path("docs/tui/filmstrip_boot.html")


class _FixedDateTime(datetime.datetime):
    @classmethod
    def now(cls, tz=None):
        return cls(2026, 12, 6, 19, 36, 0, tzinfo=tz)


async def run_scene(
    scene_name: str,
    size: Tuple[int, int] = (150, 45),
) -> str:
    """Mount deterministic scene in `ApexHudApp` and return SVG screenshot string."""
    bus = EventBus()
    skip_boot = not scene_name.startswith("boot_")
    app = ApexHudApp(
        bus=bus,
        simulator=False,
        no_anim=False,
        debug_mode=False,
        skip_boot=True,
        workspace="ai-portfolio-showcase",
    )

    with patch("datetime.datetime", _FixedDateTime):
        async with app.run_test(size=size) as pilot:
            await pilot.pause()

            if scene_name.startswith("boot_t"):
                t_val = float(scene_name.split("boot_t", 1)[1].rstrip("s"))
                boot = BootSequence(
                    bus,
                    theme_name="armory",
                    color_mode="truecolor",
                    reduced_motion=False,
                    force_full=True,
                    fixed_time_sec=t_val,
                    auto_dismiss=False,
                )
                app.push_screen(boot)
                await pilot.pause()
                if t_val >= 1.5:
                    await bus.publish(BootStepEvent(layer="L1", status="online", layer_id="L1"))
                    await bus.publish(BootStepEvent(layer="L2", status="degraded", layer_id="L2"))
                    await bus.publish(BootStepEvent(layer="L3", status="online", layer_id="L3"))
                    await bus.publish(BootStepEvent(layer="L4", status="online", layer_id="L4"))
                    await pilot.pause()
                return app.export_screenshot()

            # Common baseline telemetry for cockpit scenes
            await bus.publish(BootStepEvent(layer="Redis", status="degraded", layer_id="L2"))
            await bus.publish(BootStepEvent(layer="Chroma", status="online", layer_id="L12"))
            await bus.publish(
                RouterSwitchEvent(provider="gemini", model="Gemini 3.1 Pro", active=True, health="online", latency_ms=412.0, layer_id="L3")
            )
            await bus.publish(
                RouterSwitchEvent(provider="groq", model="Groq", active=False, health="online", latency_ms=92.0, layer_id="L1")
            )
            await bus.publish(
                TelemetryTick(
                    cpu_percent=75.0,
                    ram_percent=86.0,
                    tokens_per_sec=142.0,
                    session_usd=0.0042,
                    budget_usd=5.0,
                    model="Gemini 3.1 Pro",
                    mode="DEFAULT",
                    layer_id="L15",
                )
            )
            await bus.publish(
                TaskGraphUpdated(
                    action="replace",
                    summary="HUD analysis",
                    nodes=[
                        {"id": 1, "description": "plan", "status": "done", "deps": []},
                        {"id": 2, "description": "research", "status": "running", "deps": [1]},
                        {"id": 3, "description": "build", "status": "pending", "deps": [2]},
                    ],
                    edges=[(1, 2), (2, 3)],
                    layer_id="L4",
                )
            )
            await bus.publish(SwarmAgentUpdate(agent_name="web", role="researcher", status="running", progress=0.75, layer_id="L10B"))
            await bus.publish(SwarmAgentUpdate(agent_name="code", role="coder", status="running", progress=0.35, layer_id="L10B"))
            await bus.publish(MemoryEvent(backend="cache", operation="hit", latency_ms=41.0, bypassed_llm=True, layer_id="L12"))
            await bus.publish(CompassProgress(status="ready", files_indexed=153, total_files=153, symbols_indexed=640, raw_tokens=18000, compressed_tokens=1400, layer_id="L13"))
            await bus.publish(McpServerStatus(server="context7", status="connected", latency_ms=22.0, tools_count=2, layer_id="L4"))

            if scene_name == "idle" or scene_name == "compact":
                await bus.publish(AgentStateChanged(state="focus", message="standing by", layer_id="L19"))
            elif scene_name == "streaming":
                await bus.publish(AgentStateChanged(state="coding", message="streaming tokens", layer_id="L3"))
                await pilot.press("h", "i", "enter")
                await bus.publish(
                    TokenStream(
                        delta="Analyzing workspace modules across 24 layers...\n```python\nprint('mission control')\n```",
                        done=False,
                        section="answer",
                        model="Gemini 3.1 Pro",
                    )
                )
                await pilot.pause(0.18)
            elif scene_name == "tool_running":
                await bus.publish(AgentStateChanged(state="building", message="code_compass", layer_id="L13"))
                await bus.publish(
                    SandboxOutputEvent_safe(run_id="code_compass.analyze", stream="stdout", text="scanning 153 files...", elapsed_sec=0.4, timeout_sec=10.0, finished=False)
                )
            elif scene_name == "error_healing":
                await bus.publish(ErrorEvent(severity="error", source_component="RedisManager", message="Socket reset retry 1/3", retry_attempt=1, max_retries=3, layer_id="L2"))
                await bus.publish(RecoveredEvent(source_component="RedisManager", recovery_ms=48.0, attempt=1, max_attempts=3, detail="Disk mirror active", layer_id="L2"))
                await bus.publish(AgentStateChanged(state="healing", message="retry 1/3", layer_id="L2"))
            elif scene_name == "approval_modal":
                asyncio.create_task(
                    bus.request_approval(
                        tool="shell",
                        action="execute",
                        command="python -m pytest tests/test_tui_v2_gates.py -q",
                        sandboxed=True,
                        timeout_sec=15,
                        risk_level="medium",
                    )
                )
            elif scene_name == "slash_popup":
                await pilot.press("/", "a", "n", "a")

            await pilot.pause()
            return app.export_screenshot()


def SandboxOutputEvent_safe(**kwargs):
    from src.ui.events import SandboxOutputEvent

    return SandboxOutputEvent(**kwargs)


BOOT_SCENES = ("boot_t0.5", "boot_t1.0", "boot_t1.5", "boot_t2.5")
ALL_SCENES = BOOT_SCENES + (
    "idle",
    "streaming",
    "tool_running",
    "error_healing",
    "approval_modal",
    "slash_popup",
    "compact",
)


async def generate_artifacts(mode: str = "all") -> List[Path]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    scenes = BOOT_SCENES if mode == "boot" else ALL_SCENES
    written: List[Path] = []
    boot_cards_html: List[str] = []

    for scene in scenes:
        sizes = [(100, 30)] if scene == "compact" else [(150, 45), (100, 30)]
        for w, h in sizes:
            svg = await run_scene(scene, size=(w, h))
            safe_name = scene.replace(".", "_")
            path = OUT_DIR / f"{safe_name}_{w}x{h}.svg"
            path.write_text(svg, encoding="utf-8")
            written.append(path)
            if scene in BOOT_SCENES:
                boot_cards_html.append(
                    f'<section class="card"><h3>{scene} ({w}x{h})</h3>'
                    f'<img src="screenshots/{path.name}" alt="{scene} {w}x{h}" /></section>'
                )

    if mode in ("boot", "all"):
        from src.ui.theme import get_theme

        t = get_theme("armory")
        html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>APEX Armory HUD v2 — Boot Filmstrip</title>
<style>
  body {{ background: {t.bg}; color: {t.text}; font-family: ui-monospace, monospace; margin: 24px; }}
  h1 {{ color: {t.primary}; font-size: 18px; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(520px, 1fr)); gap: 16px; }}
  .card {{ background: {t.panel}; border: 1px solid {t.border}; border-radius: 8px; padding: 12px; }}
  .card h3 {{ margin: 0 0 8px 0; color: {t.accent}; font-size: 13px; }}
  img {{ width: 100%; height: auto; display: block; }}
</style>
</head>
<body>
<h1>APEX Armory HUD v2 — Monotonic Boot Choreography Filmstrip</h1>
<div class="grid">
{''.join(boot_cards_html)}
</div>
</body>
</html>
"""
        FILMSTRIP_HTML.parent.mkdir(parents=True, exist_ok=True)
        FILMSTRIP_HTML.write_text(html, encoding="utf-8")
        written.append(FILMSTRIP_HTML)

    return written


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Export SVG screenshots & boot filmstrip")
    parser.add_argument("target", nargs="?", default="all", choices=["boot", "all"])
    args = parser.parse_args(argv)
    files = asyncio.run(generate_artifacts(args.target))
    print(f"Generated {len(files)} TUI visual artifacts under {OUT_DIR.parent}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
