"""
Animation Quality Governor (`src/ui/governor.py`) for APEX Armory HUD v2.

Tiers:
- ULTRA (30 fps mascot, dust/starfield particles, border phase drift, scanline boot option)
- HIGH  (20 fps mascot, event-triggered pulses only)  [default starting tier]
- LOW   (10 fps, spinners + state changes only)
- OFF   (0 fps static frames)

All thresholds are time-based via `time.monotonic()` and consume existing
`TelemetryTick` CPU/RAM samples rather than spawning a second hardware sampler.
"""

from __future__ import annotations

import time
from collections import deque
from dataclasses import dataclass
from typing import Deque, Optional, Tuple


TIER_ORDER: Tuple[str, ...] = ("OFF", "LOW", "HIGH", "ULTRA")
TIER_FPS = {
    "OFF": 0.0,
    "LOW": 10.0,
    "HIGH": 20.0,
    "ULTRA": 30.0,
}


@dataclass
class GovernorMetrics:
    tier: str
    fps: float
    p95_frame_ms: float
    cpu_percent: float
    ram_percent: float
    manual_override: bool


class AnimationGovernor:
    """Adaptive quality controller keeping the TUI within frame and CPU/RAM budgets."""

    def __init__(self, initial_tier: str = "HIGH") -> None:
        self.tier: str = initial_tier if initial_tier in TIER_FPS else "HIGH"
        self.manual_override: bool = False
        self._frame_times: Deque[float] = deque(maxlen=120)
        self._cpu_percent: float = 0.0
        self._ram_percent: float = 0.0

        now = time.monotonic()
        self._promote_since: Optional[float] = None
        self._over_frame_since: Optional[float] = None
        self._over_hw_since: Optional[float] = None
        self._last_change_ts: float = now

    @property
    def target_fps(self) -> float:
        return TIER_FPS.get(self.tier, 20.0)

    @property
    def interval_sec(self) -> float:
        fps = self.target_fps
        return (1.0 / fps) if fps > 0 else 0.5

    @property
    def allow_dust(self) -> bool:
        return self.tier == "ULTRA"

    @property
    def allow_border_drift(self) -> bool:
        return self.tier == "ULTRA"

    @property
    def allow_scanlines(self) -> bool:
        return self.tier in ("ULTRA", "HIGH")

    @property
    def allow_pulses(self) -> bool:
        return self.tier in ("ULTRA", "HIGH")

    def p95_frame_ms(self) -> float:
        if not self._frame_times:
            return 0.0
        ordered = sorted(self._frame_times)
        idx = min(len(ordered) - 1, int(0.95 * (len(ordered) - 1)))
        return ordered[idx]

    def set_tier(self, tier: str, *, manual: bool = False) -> None:
        if tier not in TIER_FPS:
            return
        self.tier = tier
        self.manual_override = manual
        now = time.monotonic()
        self._promote_since = None
        self._over_frame_since = None
        self._over_hw_since = None
        self._last_change_ts = now

    def cycle_override(self) -> str:
        """F3 override cycle: HIGH -> ULTRA -> LOW -> OFF -> HIGH."""
        cycle = ("HIGH", "ULTRA", "LOW", "OFF")
        try:
            nxt = cycle[(cycle.index(self.tier) + 1) % len(cycle)]
        except ValueError:
            nxt = "HIGH"
        self.set_tier(nxt, manual=True)
        return nxt

    def record_frame(self, elapsed_ms: float, now: Optional[float] = None) -> str:
        ts = time.monotonic() if now is None else now
        self._frame_times.append(max(0.0, float(elapsed_ms)))
        self.evaluate(ts)
        return self.tier

    def record_telemetry(self, cpu_percent: float, ram_percent: float, now: Optional[float] = None) -> str:
        ts = time.monotonic() if now is None else now
        self._cpu_percent = max(0.0, float(cpu_percent))
        self._ram_percent = max(0.0, float(ram_percent))
        self.evaluate(ts)
        return self.tier

    def evaluate(self, now: Optional[float] = None) -> None:
        if self.manual_override or self.tier == "OFF":
            return
        ts = time.monotonic() if now is None else now
        p95 = self.p95_frame_ms()

        # Demotion check 1: p95 frame time > 33ms sustained 1.0s
        if p95 > 33.0:
            if self._over_frame_since is None:
                self._over_frame_since = ts
            elif (ts - self._over_frame_since) >= 1.0:
                self._demote(ts)
                return
        else:
            self._over_frame_since = None

        # Demotion check 2: CPU > 85% or RAM > 90% sustained 3.0s
        if self._cpu_percent > 85.0 or self._ram_percent > 90.0:
            if self._over_hw_since is None:
                self._over_hw_since = ts
            elif (ts - self._over_hw_since) >= 3.0:
                self._demote(ts)
                return
        else:
            self._over_hw_since = None

        # Promotion check: HIGH -> ULTRA after 20s sustained <18ms p95 and <60% CPU
        if self.tier == "HIGH" and p95 < 18.0 and self._cpu_percent < 60.0 and self._ram_percent < 85.0:
            if self._promote_since is None:
                self._promote_since = ts
            elif (ts - self._promote_since) >= 20.0:
                self.tier = "ULTRA"
                self._promote_since = None
                self._last_change_ts = ts
        else:
            self._promote_since = None

    def _demote(self, ts: float) -> None:
        idx = TIER_ORDER.index(self.tier)
        if idx > 1:  # auto-demotion never disables below LOW unless user toggles OFF
            self.tier = TIER_ORDER[idx - 1]
        self._over_frame_since = None
        self._over_hw_since = None
        self._promote_since = None
        self._last_change_ts = ts

    def snapshot(self) -> GovernorMetrics:
        return GovernorMetrics(
            tier=self.tier,
            fps=self.target_fps,
            p95_frame_ms=round(self.p95_frame_ms(), 2),
            cpu_percent=round(self._cpu_percent, 1),
            ram_percent=round(self._ram_percent, 1),
            manual_override=self.manual_override,
        )
