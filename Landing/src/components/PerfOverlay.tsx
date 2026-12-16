"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { getPerfFlags, perfRuntime } from "../lib/perfFlags";

const emptySubscribe = () => () => {};

/**
 * Lightweight ?perf=1 diagnostic overlay displaying live hardware GPU telemetry,
 * WebGL draw calls/triangles/textures/VRAM, CPU frame ms, long tasks, and tier.
 * Mounts zero DOM nodes and attaches zero observers unless ?perf=1 is present.
 */
export default function PerfOverlay() {
  const enabled = useSyncExternalStore(
    emptySubscribe,
    () => getPerfFlags().perfOverlay,
    () => false
  );
  const [snap, setSnap] = useState(() => ({ ...perfRuntime }));
  const offList = enabled ? getPerfFlags().offList : [];

  useEffect(() => {
    if (!enabled) return;

    let observer: PerformanceObserver | null = null;
    if (typeof PerformanceObserver !== "undefined") {
      try {
        observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            perfRuntime.longTaskCount += 1;
            if (entry.duration > perfRuntime.maxLongTaskMs) {
              perfRuntime.maxLongTaskMs = Number(entry.duration.toFixed(1));
            }
          }
        });
        observer.observe({ entryTypes: ["longtask"] });
      } catch {}
    }

    const id = window.setInterval(() => {
      setSnap({ ...perfRuntime });
    }, 250);

    return () => {
      window.clearInterval(id);
      observer?.disconnect();
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <aside
      data-perf-overlay="true"
      aria-label="Performance Telemetry Overlay"
      className="fixed bottom-12 left-4 z-[80] w-[320px] border border-[#111111] bg-[rgba(244,241,234,0.95)] p-2.5 text-[#111111] font-mono-label text-[11px] leading-[1.45] pointer-events-auto shadow-none"
    >
      <div className="flex items-center justify-between border-b border-[rgba(17,17,17,0.2)] pb-1 mb-1.5 font-semibold">
        <span>
          PERF // TIER {snap.activeTier}
          {snap.thermalLocked ? " (THERMAL LOCK)" : snap.isMobileTiered ? " (MOB)" : ""}
        </span>
        <span>
          {snap.fps} FPS ({snap.cpuFrameMs.toFixed(2)}ms)
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 tabular-nums">
        <span>CPU p95: {snap.cpuP95Ms.toFixed(2)}ms</span>
        <span>DPR: {snap.dpr}</span>
        <span>Calls: {snap.calls}</span>
        <span>Tris: {snap.triangles}</span>
        <span>Textures: {snap.textures}</span>
        <span>Geoms: {snap.geometries}</span>
        <span>
          VRAM: {snap.estTextureMB.toFixed(1)}/{snap.vramBudgetMB} MB
        </span>
        <span>JS Heap: {snap.usedJSHeapMB !== null ? `${snap.usedJSHeapMB} MB` : "N/A"}</span>
        <span>LongTasks: {snap.longTaskCount}</span>
        <span>Max LT: {snap.maxLongTaskMs}ms</span>
      </div>

      <div className="mt-1.5 pt-1 border-t border-[rgba(17,17,17,0.16)] text-[10px] text-[#33373E] break-all">
        <div>GPU: {snap.renderer}</div>
        {snap.thermalDowngradeReason && (
          <div className="text-[#8A5A00]">Thermal: {snap.thermalDowngradeReason}</div>
        )}
        {offList.length > 0 && <div className="text-[#B91C2E]">OFF: {offList.join(", ")}</div>}
      </div>
    </aside>
  );
}
