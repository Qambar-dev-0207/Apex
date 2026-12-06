"""
Per-tier empirical performance benchmark for APEX Armory HUD v2.
Measures startup latency, idle CPU %, busy peak CPU %, p95 frame time, max frame time,
and RSS memory across `ULTRA`, `HIGH`, `LOW`, and `OFF` AnimationGovernor tiers.

Usage:
    python -m src.ui.dev.benchmark
"""

from __future__ import annotations

import asyncio
import os
import time
from typing import Dict

import psutil

from src.ui.app import ApexHudApp
from src.ui.dev.simulator import run_demo_scenario
from src.ui.events import EventBus


async def measure_tier(tier: str, idle_sec: float = 2.0, busy_sec: float = 2.5) -> Dict[str, float]:
    proc = psutil.Process(os.getpid())
    bus = EventBus()

    t0 = time.perf_counter()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True, no_anim=(tier == "OFF"))
    async with app.run_test(size=(150, 45)) as pilot:
        await pilot.pause()
        startup_ms = (time.perf_counter() - t0) * 1000.0
        app.governor.set_tier(tier, manual=True)
        app._apply_governor_tier()

        cpu_before_idle = proc.cpu_times()
        wall_before_idle = time.perf_counter()
        await asyncio.sleep(idle_sec)
        await pilot.pause()
        cpu_after_idle = proc.cpu_times()
        wall_idle = max(0.001, time.perf_counter() - wall_before_idle)
        idle_cpu_pct = ((cpu_after_idle.user + cpu_after_idle.system) - (cpu_before_idle.user + cpu_before_idle.system)) / wall_idle * 100.0

        cpu_before_busy = proc.cpu_times()
        wall_before_busy = time.perf_counter()
        await run_demo_scenario(bus, duration_sec=busy_sec, speed=6.0, loop_forever=False, auto_approve_modals=True)
        await pilot.pause(0.05)
        cpu_after_busy = proc.cpu_times()
        wall_busy = max(0.001, time.perf_counter() - wall_before_busy)
        busy_cpu_pct = ((cpu_after_busy.user + cpu_after_busy.system) - (cpu_before_busy.user + cpu_before_busy.system)) / wall_busy * 100.0

        rss_mb = proc.memory_info().rss / (1024.0 * 1024.0)
        return {
            "startup_ms": round(startup_ms, 2),
            "idle_cpu_pct": round(idle_cpu_pct, 2),
            "peak_cpu_pct": round(busy_cpu_pct, 2),
            "p95_frame_ms": round(app.governor.p95_frame_ms(), 2),
            "max_frame_ms": round(app.max_frame_ms, 2),
            "rss_mb": round(rss_mb, 2),
        }


async def run_all_tiers() -> Dict[str, Dict[str, float]]:
    results: Dict[str, Dict[str, float]] = {}
    for tier in ("ULTRA", "HIGH", "LOW", "OFF"):
        results[tier] = await measure_tier(tier)
    return results


def main() -> int:
    results = asyncio.run(run_all_tiers())
    print("APEX Armory HUD v2 Performance Report:")
    for tier, m in results.items():
        print(
            f"  {tier:<5} | startup={m['startup_ms']}ms | idle_cpu={m['idle_cpu_pct']}% "
            f"| peak_cpu={m['peak_cpu_pct']}% | p95={m['p95_frame_ms']}ms "
            f"| max={m['max_frame_ms']}ms | rss={m['rss_mb']}MB"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
