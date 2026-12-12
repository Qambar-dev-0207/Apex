"use client";

import { useState } from "react";

type MemoryLayer = "all" | "session" | "chroma" | "compass";

const MEMORY_LAYERS = [
  {
    id: "session" as const,
    name: "Session state (Redis + JSON fallback)",
    module: "RedisManager · src/services/memory.py",
    badge: "No Redis daemon required on Windows",
    summary:
      "Stores short-term multi-turn SessionContext in Redis when reachable, and automatically falls back to local disk persistence (data/session_history.json) with a 30s retry cooldown when Redis is absent.",
    specs: [
      { label: "Fallback path", value: "data/session_history.json" },
      { label: "History cap", value: "20 turns (summarize-before-drop)" },
    ],
  },
  {
    id: "chroma" as const,
    name: "Vector memory (ChromaDB local ONNX)",
    module: "ChromaManager & ResponseCache · src/services/memory.py",
    badge: "384-d local embeddings",
    summary:
      "Persists project-isolated memories using ChromaDB DefaultEmbeddingFunction() (all-MiniLM-L6-v2, 384 dimensions running locally via ONNX) with where={\"project_name\": ...} isolation.",
    specs: [
      { label: "Embedding dim", value: "384 (all-MiniLM-L6-v2)" },
      { label: "Eval set (n=5)", value: "Recall@3 = 1.0 · MRR = 1.0" },
    ],
  },
  {
    id: "compass" as const,
    name: "CodeCompass AST index",
    module: "CodeCompass · src/services/code_compass.py",
    badge: "8x–20x token reduction",
    summary:
      "Parses Python ASTs and generic module symbols into compact signatures instead of shipping full source files into prompts, cutting token volume to 5%–12% of raw file size.",
    specs: [
      { label: "Cold index build", value: "668.80 ms (full repo)" },
      { label: "Symbol lookup mean", value: "5.75 ms" },
    ],
  },
];

export default function MemorySection() {
  const [activeLayer, setActiveLayer] = useState<MemoryLayer>("all");

  return (
    <section
      id="memory"
      className="w-full bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
      aria-label="Hybrid Memory and AST Context"
    >
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)]">
        {/* Header */}
        <div className="p-6 sm:p-8 lg:p-10 border-b border-[rgba(238,240,245,0.09)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-[660px]">
            <div className="font-code text-[12px] text-[#848D9C] mb-2">
              <span className="text-[#FF5A26]">06</span> · Hybrid memory &amp; AST context
            </div>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#EEF0F5] tracking-[-0.02em]">
              Project-isolated context without mandatory cloud embeddings
            </h2>
          </div>

          <div
            className="inline-flex flex-wrap gap-1 rounded-lg bg-[#101216] border border-[rgba(238,240,245,0.12)] p-1 self-start lg:self-end"
            role="tablist"
            aria-label="Filter memory layers"
          >
            {(
              [
                ["all", "All layers"],
                ["session", "Session"],
                ["chroma", "ChromaDB"],
                ["compass", "CodeCompass"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeLayer === id}
                onClick={() => setActiveLayer(id)}
                className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
                  activeLayer === id
                    ? "bg-[#171A20] text-[#EEF0F5]"
                    : "text-[#848D9C] hover:text-[#A8B0BE]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 3-Column Memory Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-[rgba(238,240,245,0.09)]">
          {MEMORY_LAYERS.map((layer) => {
            const highlighted = activeLayer === "all" || activeLayer === layer.id;
            return (
              <div
                key={layer.id}
                className={`p-6 sm:p-8 flex flex-col justify-between gap-6 transition-opacity duration-150 ${
                  highlighted ? "bg-[#0A0B0D] opacity-100" : "bg-[#0A0B0D] opacity-40"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-code text-[12px] text-[#FF5A26]">{layer.badge}</span>
                  </div>
                  <h3 className="text-[17px] font-medium text-[#EEF0F5] mb-1">{layer.name}</h3>
                  <div className="font-code text-[12px] text-[#848D9C] mb-4">{layer.module}</div>
                  <p className="text-[14px] text-[#A8B0BE] leading-[1.6]">{layer.summary}</p>
                </div>

                <div className="pt-4 border-t border-[rgba(238,240,245,0.08)] space-y-2">
                  {layer.specs.map((spec) => (
                    <div key={spec.label} className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="text-[#848D9C]">{spec.label}</span>
                      <span className="font-code text-[#EEF0F5]">{spec.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
