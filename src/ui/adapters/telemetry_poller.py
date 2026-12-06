"""
Non-blocking background telemetry poller publishing `TelemetryTick` onto `EventBus`.
All sync `psutil` / SQLite lookups run in `asyncio.to_thread(...)`.
"""

from __future__ import annotations

import asyncio
import contextlib
from typing import Any, Optional

from src.ui.events import EventBus, TelemetryTick


def _sample_system_vitals(engine: Optional[Any] = None) -> dict[str, Any]:
    import psutil

    cpu = float(psutil.cpu_percent(interval=None))
    ram = float(psutil.virtual_memory().percent)
    thermal_c: Optional[float] = None
    try:
        temps = psutil.sensors_temperatures()  # type: ignore[attr-defined]
        if temps:
            for entries in temps.values():
                if entries:
                    thermal_c = float(entries[0].current)
                    break
    except Exception:
        thermal_c = None

    session_usd = 0.0
    budget_usd = 5.0
    model = ""
    mode = "DEFAULT"
    if engine is not None:
        try:
            spend_tracker = getattr(engine, "spend_tracker", None)
            if spend_tracker is not None and hasattr(spend_tracker, "get_today_spend"):
                session_usd = float(spend_tracker.get_today_spend() or 0.0)
            predictor = getattr(engine, "predictor", None)
            if predictor is not None and hasattr(predictor, "get_spend_summary"):
                summary = predictor.get_spend_summary() or {}
                session_usd = float(summary.get("today_cost", session_usd))
                budget_usd = float(summary.get("cost_threshold", budget_usd))
        except Exception:
            pass
        if getattr(engine, "economy_mode", False):
            mode = "ECONOMY"
        elif getattr(engine, "genius_mode", False) or getattr(engine, "auto_think_enabled", False):
            mode = "GENIUS"
        router = getattr(engine, "router", None)
        if router is not None:
            model = str(getattr(router, "last_model", "") or getattr(router, "coding_model", ""))

    return {
        "cpu_percent": cpu,
        "ram_percent": ram,
        "thermal_c": thermal_c,
        "session_usd": session_usd,
        "budget_usd": budget_usd,
        "model": model,
        "mode": mode,
    }


class TelemetryPoller:
    """Periodic asyncio background poller emitting `TelemetryTick`."""

    def __init__(
        self,
        bus: EventBus,
        *,
        engine: Optional[Any] = None,
        interval_sec: float = 1.0,
    ) -> None:
        self.bus = bus
        self.engine = engine
        self.interval_sec = max(0.5, float(interval_sec))
        self._task: Optional[asyncio.Task[Any]] = None
        self._running: bool = False

    def start(self) -> None:
        if self._task is not None and not self._task.done():
            return
        self._running = True
        self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        self._running = False
        if self._task is not None and not self._task.done():
            self._task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._task
        self._task = None

    async def _loop(self) -> None:
        while self._running:
            try:
                sample = await asyncio.to_thread(_sample_system_vitals, self.engine)
                await self.bus.publish(
                    TelemetryTick(
                        cpu_percent=sample["cpu_percent"],
                        ram_percent=sample["ram_percent"],
                        thermal_c=sample["thermal_c"],
                        gpu_percent=None,
                        throttled=sample["cpu_percent"] >= 90.0 or sample["ram_percent"] >= 90.0,
                        session_usd=sample["session_usd"],
                        budget_usd=sample["budget_usd"],
                        model=sample["model"] or "APEX Router",
                        mode=sample["mode"],
                        simulated=False,
                        source="telemetry_poller",
                    )
                )
            except asyncio.CancelledError:
                raise
            except Exception:
                pass
            await asyncio.sleep(self.interval_sec)
