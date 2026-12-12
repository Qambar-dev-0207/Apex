"use client";

import { useState } from "react";
import { Cloud, Lock } from "lucide-react";

type RoutingMode = "hybrid" | "offline";

interface ModelCard {
  id: string;
  name: string;
  provider: string;
  role: string;
  sourceFile: string;
  hybridBehavior: string;
  offlineBehavior: string;
  dataBoundary: string;
}

const MODEL_CARDS: ModelCard[] = [
  {
    id: "planner",
    name: "gemini-3.8-flash",
    provider: "Google Gemini",
    role: "Task DAG planner & classifier",
    sourceFile: "src/models/thinking_path.py",
    hybridBehavior: "Active by default for DAG decomposition, Socratic critique, and vision OCR.",
    offlineBehavior: "Bypassed. Local OllamaClient generates ExecutionPlan DAGs via JSON coercion.",
    dataBoundary: "Hybrid: sends prompt & AST summary. Offline: 0 outbound bytes.",
  },
  {
    id: "coder",
    name: "mimo-v2.5-pro",
    provider: "Xiaomi MiMo",
    role: "AgentHarness coding loop",
    sourceFile: "src/models/mimo_path.py",
    hybridBehavior: "Primary tool-calling brain for multi-file AgentHarness edits and coding stages.",
    offlineBehavior: "Bypassed. AgentHarness switches to Ollama OpenAI-compatible /v1 endpoint.",
    dataBoundary: "Hybrid: sends target file slices & tool results. Offline: 0 outbound bytes.",
  },
  {
    id: "fast",
    name: "llama-3.1-8b",
    provider: "Groq",
    role: "Fast streaming & fallback",
    sourceFile: "src/models/fast_path.py",
    hybridBehavior: "Handles low-complexity conversational turns and AgentHarness fallback on MiMo error.",
    offlineBehavior: "Bypassed. Local Ollama fast chat path handles streaming responses.",
    dataBoundary: "Hybrid: sends low-complexity prompt. Offline: 0 outbound bytes.",
  },
  {
    id: "local",
    name: "qwen2.5-coder + nomic-embed-text",
    provider: "Ollama (localhost:11434)",
    role: "Local execution & offline failover",
    sourceFile: "src/models/local_path.py",
    hybridBehavior: "Used automatically when cloud API keys are absent or providers time out.",
    offlineBehavior: "Primary runtime when APEX_SOVEREIGN=1 or APEX_LOCAL=1 is set.",
    dataBoundary: "Always 100% local on device (plus llava:latest for local vision).",
  },
];

export default function ModelRoutingSection() {
  const [mode, setMode] = useState<RoutingMode>("hybrid");

  return (
    <section
      id="models"
      className="w-full bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
      aria-label="Model Routing and Data Boundaries"
    >
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)]">
        {/* Header + Mode Switch */}
        <div className="p-6 sm:p-8 lg:p-10 border-b border-[rgba(238,240,245,0.09)] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-[660px]">
            <div className="font-code text-[12px] text-[#848D9C] mb-2">
              <span className="text-[#FF5A26]">05</span> · Model routing &amp; data boundary
            </div>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#EEF0F5] tracking-[-0.02em] mb-2">
              Local-first, multi-provider by default — air-gapped with one flag
            </h2>
            <p className="text-[14px] text-[#A8B0BE] leading-[1.6]">
              By default, APEX routes planning and code loops to cloud APIs while keeping indexing, vectors, and snapshots local. Set <code className="font-code text-[#EEF0F5]">APEX_SOVEREIGN=1</code> to run the full DAG and harness pipeline offline via Ollama.
            </p>
          </div>

          {/* Mode Toggle */}
          <div
            className="inline-flex rounded-lg bg-[#101216] border border-[rgba(238,240,245,0.12)] p-1 shrink-0 self-start lg:self-end"
            role="tablist"
            aria-label="Routing mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "hybrid"}
              onClick={() => setMode("hybrid")}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
                mode === "hybrid"
                  ? "bg-[#171A20] text-[#EEF0F5] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                  : "text-[#848D9C] hover:text-[#A8B0BE]"
              }`}
            >
              <Cloud size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>Default (Cloud-hybrid)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "offline"}
              onClick={() => setMode("offline")}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
                mode === "offline"
                  ? "bg-[#171A20] text-[#EEF0F5] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                  : "text-[#848D9C] hover:text-[#A8B0BE]"
              }`}
            >
              <Lock size={15} strokeWidth={1.5} className={mode === "offline" ? "text-[#4CC38A]" : ""} aria-hidden="true" />
              <span>Offline (APEX_SOVEREIGN=1)</span>
            </button>
          </div>
        </div>

        {/* 4-Column Model Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-b border-[rgba(238,240,245,0.09)] divide-y sm:divide-y-0 sm:divide-x divide-[rgba(238,240,245,0.09)]">
          {MODEL_CARDS.map((card) => {
            const isLocalCard = card.id === "local";
            const isActiveInCurrentMode = mode === "hybrid" ? !isLocalCard : isLocalCard;

            return (
              <div
                key={card.id}
                className={`p-6 flex flex-col justify-between gap-4 transition-colors duration-150 ${
                  isActiveInCurrentMode ? "bg-[#0A0B0D]" : "bg-[#0D0F12] opacity-75"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-code text-[12px] text-[#848D9C]">{card.provider}</span>
                    <span
                      className={`font-code text-[11px] px-2 py-0.5 rounded ${
                        isActiveInCurrentMode
                          ? mode === "offline"
                            ? "bg-[#4CC38A]/15 text-[#4CC38A]"
                            : "bg-[#FF5A26]/15 text-[#FF6E40]"
                          : "bg-[#171A20] text-[#848D9C]"
                      }`}
                    >
                      {mode === "hybrid"
                        ? isLocalCard
                          ? "Failover"
                          : "Active"
                        : isLocalCard
                        ? "Active"
                        : "Bypassed"}
                    </span>
                  </div>

                  <h3 className="font-code text-[15px] font-medium text-[#EEF0F5] mb-1">
                    {card.name}
                  </h3>
                  <div className="text-[13px] text-[#A8B0BE] mb-3">{card.role}</div>

                  <p className="text-[13px] text-[#A8B0BE] leading-[1.55]">
                    {mode === "hybrid" ? card.hybridBehavior : card.offlineBehavior}
                  </p>
                </div>

                <div className="pt-3 border-t border-[rgba(238,240,245,0.08)] space-y-1">
                  <div className="font-code text-[12px] text-[#848D9C]">{card.sourceFile}</div>
                  <div className="text-[12px] text-[#848D9C]">{card.dataBoundary}</div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Honest Data Boundary Summary Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 bg-[#101216] divide-y md:divide-y-0 md:divide-x divide-[rgba(238,240,245,0.09)]">
          <div className="p-6">
            <div className="text-[14px] font-medium text-[#EEF0F5] mb-1.5">
              Always stays on device
            </div>
            <p className="text-[13px] text-[#A8B0BE] leading-[1.6]">
              ChromaDB vectors (<code className="font-code text-[#EEF0F5]">all-MiniLM-L6-v2</code> 384-d ONNX), CodeCompass AST cache, local session JSON fallback, pre-write file snapshots (<code className="font-code text-[#EEF0F5]">backups/</code>), and <code className="font-code text-[#EEF0F5]">.env</code> / <code className="font-code text-[#EEF0F5]">.ssh/</code> secrets blocked from harness reads/writes.
            </p>
          </div>
          <div className="p-6">
            <div className="text-[14px] font-medium text-[#EEF0F5] mb-1.5">
              What leaves the device in Default mode
            </div>
            <p className="text-[13px] text-[#A8B0BE] leading-[1.6]">
              Task prompts, AST signatures, and targeted file snippets are sent over HTTPS to configured API providers (Google Gemini, Xiaomi MiMo, Groq, or OpenRouter). Set <code className="font-code text-[#EEF0F5]">APEX_SOVEREIGN=1</code> to disable all cloud model calls.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
