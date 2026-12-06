"""
Empirical TUI performance benchmark measuring real startup latency, idle CPU %,
active simulator peak CPU %, RSS memory MB, and max frame render duration.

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


async def measure_tui_performance(idle_sec: float = 4.0, busy_sec: float = 5.0) -> Dict[str, float]:
    proc = psutil.Process(os.getpid())
    bus = EventBus()

    t0 = time.perf_counter()
    app = ApexHudApp(bus=bus, simulator=False, skip_boot=True)
    async with app.run_test(size=(160, 50)) as pilot:
        await pilot.pause()
        startup_ms = (time.perf_counter() - t0) * 1000.0

        # Measure idle CPU (no events arriving, mascot breathing/blink loop active)
        cpu_before_idle = proc.cpu_times()
        wall_before_idle = time.perf_counter()
        await asyncio.sleep(idle_sec)
        await pilot.pause()
        cpu_after_idle = proc.cpu_times()
        wall_idle = max(0.001, time.perf_counter() - wall_before_idle)
        idle_cpu_pct = ((cpu_after_idle.user + cpu_after_idle.system) - (cpu_before_idle.user + cpu_before_idle.system)) / wall_idle * 100.0

        # Measure active simulator CPU + watchdog max frame ms
        cpu_before_busy = proc.cpu_times()
        wall_before_busy = time.perf_counter()
        await run_demo_scenario(bus, duration_sec=busy_sec, speed=6.0, loop_forever=False, auto_approve_modals=True)
        await pilot.pause(0.1)
        cpu_after_busy = proc.cpu_times()
        wall_busy = max(0.001, time.perf_counter() - wall_before_busy)
        busy_cpu_pct = ((cpu_after_busy.user + cpu_after_busy.system) - (cpu_before_busy.user + cpu_before_busy.system)) / wall_busy * 100.0

        rss_mb = proc.memory_info().rss / (1024.0 * 1024.0)
        return {
            "startup_ms": round(startup_ms, 2),
            "idle_cpu_pct": round(idle_cpu_pct, 2),
            "busy_cpu_pct": round(busy_cpu_pct, 2),
            "rss_mb": round(rss_mb, 2),
            "max_frame_ms": round(app.max_frame_ms, 2),
            "slow_frames": float(app.slow_frames_count),
        }


def main() -> int:
    metrics = asyncio.run(measure_tui_performance())
    print("APEX Armory HUD Performance Benchmark:")
    for k, v in metrics.items():
        print(f"  {k}: {v}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
