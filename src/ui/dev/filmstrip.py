"""
Deterministic SVG screenshot & HTML filmstrip generator for APEX Armory HUD v2.1.

Covers:
- HERO (`hero`)
- HERO -> WORK transition frames (`trans_t0.00` .. `trans_t0.50` every 50ms)
- WORK idle (`idle`), WORK streaming (`streaming`), tool running (`tool_running`),
  error+healing (`error_healing`), approval modal (`approval_modal`),
  slash popup (`slash_popup`), compact breakpoint (`compact`), and boot choreography (`boot`).

Usage:
    python -m src.ui.dev.filmstrip transition
    python -m src.ui.dev.filmstrip all
"""

from __future__ import annotations

import argparse
import asyncio
import datetime
from pathlib import Path
from typing import List, Tuple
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
    SandboxOutputEvent,
    SwarmAgentUpdate,
    TaskGraphUpdated,
    TelemetryTick,
    TokenStream,
)
from src.ui.theme import get_theme
from src.ui.widgets.boot_sequence import BootSequence

OUT_DIR = Path("docs/tui/screenshots")
FILMSTRIP_BOOT_HTML = Path("docs/tui/filmstrip_boot.html")
FILMSTRIP_TRANSITION_HTML = Path("docs/tui/filmstrip_transition.html")


class _FixedDateTime(datetime.datetime):
    @classmethod
    def now(cls, tz=None):
        return cls(2026, 12, 6, 20, 10, 0, tzinfo=tz)


async def _seed_common(bus: EventBus, *, in_work: bool = True) -> None:
    await bus.publish(BootStepEvent(layer="Redis", status="online", layer_id="L2", latency_ms=41.0))
    await bus.publish(BootStepEvent(layer="Chroma", status="online", layer_id="L12"))
    await bus.publish(
        RouterSwitchEvent(provider="gemini", model="Gemini 3.1 Pro", active=True, health="online", layer_id="L3")
    )
    await bus.publish(
        RouterSwitchEvent(provider="groq", model="Groq", active=False, health="online", layer_id="L1")
    )
    await bus.publish(
        RouterSwitchEvent(provider="mimo", model="MiMo", active=False, health="online", layer_id="L7")
    )
    await bus.publish(
        CompassProgress(status="ready", files_indexed=153, total_files=153, symbols_indexed=640, raw_tokens=18000, compressed_tokens=1400, layer_id="L13")
    )
    if not in_work:
        await bus.publish(
            TelemetryTick(cpu_percent=18.0, ram_percent=42.0, tokens_per_sec=0.0, session_usd=0.0, budget_usd=5.0, model="Gemini 3.1 Pro", layer_id="L15")
        )
        return

    await bus.publish(
        TelemetryTick(cpu_percent=42.0, ram_percent=81.0, tokens_per_sec=142.0, session_usd=0.0042, budget_usd=5.0, model="Gemini 3.1 Pro", layer_id="L15")
    )
    await bus.publish(
        TaskGraphUpdated(
            action="replace",
            summary="analyze",
            nodes=[
                {"id": 1, "description": "plan", "status": "done", "deps": []},
                {"id": 2, "description": "research", "status": "running", "deps": [1]},
                {"id": 3, "description": "build", "status": "pending", "deps": [2]},
            ],
            edges=[(1, 2), (2, 3)],
            layer_id="L4",
        )
    )


async def run_scene(scene_name: str, size: Tuple[int, int] = (150, 45)) -> str:
    bus = EventBus()
    start_work = scene_name not in ("hero",) and not scene_name.startswith(("boot_", "trans_"))
    app = ApexHudApp(
        bus=bus,
        simulator=False,
        no_anim=True,
        debug_mode=False,
        skip_boot=True,
        workspace="ai-portfolio-showcase",
        start_in_work=start_work,
    )

    with patch("datetime.datetime", _FixedDateTime), patch("src.core.time_context.datetime", _FixedDateTime):
        async with app.run_test(size=size) as pilot:
            await pilot.pause()

            if scene_name.startswith("boot_t"):
                t_val = float(scene_name.split("boot_t", 1)[1].rstrip("s"))
                boot = BootSequence(
                    bus, theme_name="armory", color_mode="truecolor", reduced_motion=False, force_full=True, fixed_time_sec=t_val, auto_dismiss=False
                )
                app.push_screen(boot)
                await pilot.pause()
                if t_val >= 1.5:
                    await bus.publish(BootStepEvent(layer="L1", status="online", layer_id="L1"))
                    await bus.publish(BootStepEvent(layer="L2", status="degraded", layer_id="L2"))
                    await bus.publish(BootStepEvent(layer="L3", status="online", layer_id="L3"))
                    await pilot.pause()
                return app.export_screenshot()

            if scene_name.startswith("trans_t"):
                t_sec = float(scene_name.split("trans_t", 1)[1])
                await _seed_common(bus, in_work=False)
                await bus.publish(TaskGraphUpdated(action="replace", summary="analyze", nodes=[{"id": 1, "description": "plan", "status": "running", "deps": []}], edges=[]))
                app.in_hero = True
                app.enter_work_mode(fixed_progress=min(1.0, max(0.0, t_sec / 0.40)))
                await pilot.pause()
                return app.export_screenshot()

            if scene_name == "hero":
                await _seed_common(bus, in_work=False)
            elif scene_name == "idle" or scene_name == "compact":
                await _seed_common(bus, in_work=True)
                await bus.publish(AgentStateChanged(state="focus", message="153 files", layer_id="L19"))
            elif scene_name == "streaming":
                await _seed_common(bus, in_work=True)
                await bus.publish(AgentStateChanged(state="coding", message="streaming", layer_id="L3"))
                await pilot.press("a", "n", "a", "l", "y", "z", "e", "enter")
                await bus.publish(
                    TokenStream(delta="Inspecting repository layers.\n```python\nprint('ok')\n```", done=False, section="answer", model="Gemini 3.1 Pro")
                )
            elif scene_name == "tool_running":
                await _seed_common(bus, in_work=True)
                await bus.publish(
                    SandboxOutputEvent(run_id="code_compass.analyze", stream="stdout", text="scanning...", elapsed_sec=0.4, timeout_sec=10.0, finished=False)
                )
            elif scene_name == "error_healing":
                await _seed_common(bus, in_work=True)
                await bus.publish(ErrorEvent(severity="error", source_component="RedisManager", message="Socket reset", retry_attempt=1, max_retries=3, layer_id="L2"))
                await bus.publish(RecoveredEvent(source_component="RedisManager", recovery_ms=48.0, attempt=1, max_attempts=3, detail="Disk mirror", layer_id="L2"))
                await bus.publish(AgentStateChanged(state="healing", message="1/3", layer_id="L2"))
            elif scene_name == "approval_modal":
                await _seed_common(bus, in_work=True)
                asyncio.create_task(
                    bus.request_approval(
                        tool="shell", action="execute", command="python -m pytest tests/test_tui_v2_gates.py -q", sandboxed=True, timeout_sec=15, risk_level="medium"
                    )
                )
            elif scene_name == "slash_popup":
                await _seed_common(bus, in_work=True)
                await pilot.press("/", "a", "n", "a")

            await pilot.pause()
            return app.export_screenshot()


BOOT_SCENES = ("boot_t0.5", "boot_t1.0", "boot_t1.5", "boot_t2.5")
TRANSITION_SCENES = tuple(f"trans_t{ms / 1000:.2f}" for ms in range(0, 550, 50))
CORE_SCENES = ("hero", "idle", "streaming", "tool_running", "error_healing", "approval_modal", "slash_popup", "compact")


def _write_filmstrip_html(path: Path, title: str, cards: List[str]) -> None:
    t = get_theme("armory")
    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>{title}</title>
<style>
  body {{ background: {t.bg}; color: {t.text}; font-family: ui-monospace, monospace; margin: 24px; }}
  h1 {{ color: {t.primary}; font-size: 16px; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(480px, 1fr)); gap: 16px; }}
  .card {{ background: {t.panel}; border: 1px solid {t.border}; border-radius: 6px; padding: 12px; }}
  .card h3 {{ margin: 0 0 8px 0; color: {t.text_secondary}; font-size: 12px; }}
  img {{ width: 100%; height: auto; display: block; }}
</style>
</head>
<body>
<h1>{title}</h1>
<div class="grid">{''.join(cards)}</div>
</body>
</html>
"""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(html, encoding="utf-8")


async def generate_artifacts(mode: str = "all") -> List[Path]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    written: List[Path] = []

    if mode in ("boot", "all"):
        boot_cards: List[str] = []
        for scene in BOOT_SCENES:
            for w, h in ((150, 45), (100, 30)):
                svg = await run_scene(scene, size=(w, h))
                p = OUT_DIR / f"{scene.replace('.', '_')}_{w}x{h}.svg"
                p.write_text(svg, encoding="utf-8")
                written.append(p)
                boot_cards.append(f'<section class="card"><h3>{scene} ({w}x{h})</h3><img src="screenshots/{p.name}" /></section>')
        _write_filmstrip_html(FILMSTRIP_BOOT_HTML, "APEX v2.1 — Boot Choreography Filmstrip", boot_cards)
        written.append(FILMSTRIP_BOOT_HTML)

    if mode in ("transition", "all"):
        trans_cards: List[str] = []
        for scene in TRANSITION_SCENES:
            svg = await run_scene(scene, size=(150, 45))
            p = OUT_DIR / f"{scene.replace('.', '_')}_150x45.svg"
            p.write_text(svg, encoding="utf-8")
            written.append(p)
            trans_cards.append(f'<section class="card"><h3>{scene} (150x45)</h3><img src="screenshots/{p.name}" /></section>')
        _write_filmstrip_html(FILMSTRIP_TRANSITION_HTML, "APEX v2.1 — HERO -> WORK Transition (0..500ms @ 50ms)", trans_cards)
        written.append(FILMSTRIP_TRANSITION_HTML)

    if mode == "all":
        for scene in CORE_SCENES:
            sizes = [(100, 30)] if scene == "compact" else [(150, 45), (100, 30)]
            for w, h in sizes:
                svg = await run_scene(scene, size=(w, h))
                p = OUT_DIR / f"{scene}_{w}x{h}.svg"
                p.write_text(svg, encoding="utf-8")
                written.append(p)

    return written


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Export v2.1 SVG screenshots & filmstrips")
    parser.add_argument("target", nargs="?", default="all", choices=["boot", "transition", "all"])
    args = parser.parse_args(argv)
    files = asyncio.run(generate_artifacts(args.target))
    print(f"Generated {len(files)} TUI visual artifacts under {OUT_DIR.parent}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
