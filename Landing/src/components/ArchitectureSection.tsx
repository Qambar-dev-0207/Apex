"use client";

import { Layers, Database, ShieldCheck, Terminal } from "lucide-react";

interface SubsystemCard {
  num: string;
  name: string;
  module: string;
  summary: string;
  items: string[];
  icon: typeof Layers;
}

const SUBSYSTEMS: SubsystemCard[] = [
  {
    num: "01",
    name: "Routing & planning",
    module: "src/core/reflex.py · src/models/thinking_path.py",
    summary:
      "Fast pre-LLM regex and intent-prototype matching avoids model calls on trivial commands; complex goals compile into acyclic ExecutionPlans.",
    icon: Layers,
    items: [
      "Reflex regex pre-filter (< 10 µs match for greetings & slash commands)",
      "Speculative PrefetchBundle (memory, AST, workspace) with waste gating",
      "Plan schema coercion validating acyclic step dependencies (dep < step.id)",
    ],
  },
  {
    num: "02",
    name: "Memory & AST context",
    module: "src/services/memory.py · src/services/code_compass.py",
    summary:
      "Combines short-term session history (Redis with local JSON fallback) with local ChromaDB vectors and Tree-sitter/Python AST signature maps.",
    icon: Database,
    items: [
      "Session state: Redis with automatic fallback to data/session_history.json",
      "Semantic store: ChromaDB DefaultEmbeddingFunction (384-d local ONNX)",
      "CodeCompass: AST signature index at 5%–12% of raw source token size",
    ],
  },
  {
    num: "03",
    name: "AgentHarness & tools",
    module: "src/core/harness.py · src/tools/registry.py",
    summary:
      "Executes multi-step tool calls inside project-scoped boundaries with pre-write snapshots, atomic multi-edits, and protected-path blocks.",
    icon: ShieldCheck,
    items: [
      "BLOCKED_PATHS guard rejects writes to .git/, .env, id_rsa, and .ssh/",
      "Auto-snapshot on first write per file into backups/harness_<timestamp>/",
      "Atomic multi_edit aborts all chunks if any old_string match fails",
    ],
  },
  {
    num: "04",
    name: "CLI & Armory HUD",
    module: "main.py · docs/tui.md",
    summary:
      "Interactive Rich terminal interface with an optional Textual Armory HUD (--tui), live CPU/RAM vitals, and 60+ slash commands.",
    icon: Terminal,
    items: [
      "Default Rich REPL or full-screen Textual Armory HUD (python main.py --tui)",
      "Direct shell passthrough (!cmd) and /harness, /swarm, /forge commands",
      "Windows 11 AppLauncher with exact hash, semantic alias, and fuzzy matching",
    ],
  },
];

const DAG_TOOLS = [
  "filesystem",
  "shell",
  "git",
  "python_executor",
  "code_compass",
  "knowledge_forge",
  "swarm",
  "think_partner",
  "mcp",
  "vision",
  "web_search",
  "web_fetch",
  "workspace",
  "diff",
  "codebase_index",
  "app_launcher",
  "desktop_control",
  "hardware",
  "todo",
  "weather",
  "api_connector",
  "research_swarm",
];

const HARNESS_TOOL_GROUPS = [
  {
    group: "Filesystem (10)",
    tools: "view, write, edit, multi_edit, create_dir, delete, list_dir, tree, glob, grep",
  },
  {
    group: "Shell, Git & Tasks (6)",
    tools: "bash, git, diff_preview, todo_add, todo_list, todo_done",
  },
  {
    group: "Search, AST & System (19)",
    tools:
      "web_search, web_fetch, code_compass, codebase_index, vision_ocr, app_launcher, hardware_vitals, memory_query, done, +10 workspace & MCP schemas",
  },
];

export default function ArchitectureSection() {
  return (
    <section
      id="architecture"
      className="w-full bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
      aria-label="System Architecture"
    >
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)]">
        {/* Section Header */}
        <div className="p-6 sm:p-8 lg:p-10 border-b border-[rgba(238,240,245,0.09)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-[660px]">
            <div className="font-code text-[12px] text-[#848D9C] mb-2">
              <span className="text-[#FF5A26]">03</span> · System architecture
            </div>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#EEF0F5] tracking-[-0.02em]">
              Four exposed subsystems, zero hidden state
            </h2>
          </div>
          <p className="text-[14px] text-[#A8B0BE] max-w-[440px]">
            Every capability maps directly to a Python module in src/, with explicit registries for DAG planning and autonomous harness execution.
          </p>
        </div>

        {/* 2x2 Subsystem Grid (all visible, no hidden accordions) */}
        <div className="grid grid-cols-1 md:grid-cols-2 border-b border-[rgba(238,240,245,0.09)]">
          {SUBSYSTEMS.map((sub, idx) => {
            const Icon = sub.icon;
            const borderClasses = [
              "md:border-r border-b",
              "border-b",
              "md:border-r border-b md:border-b-0",
              "",
            ][idx];

            return (
              <div
                key={sub.num}
                className={`p-6 sm:p-8 bg-[#0A0B0D] hover:bg-[#101216] transition-colors duration-150 border-[rgba(238,240,245,0.09)] ${borderClasses}`}
              >
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-[#171A20] border border-[rgba(238,240,245,0.1)] flex items-center justify-center shrink-0">
                      <Icon size={16} strokeWidth={1.5} className="text-[#A8B0BE]" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-[16px] font-medium text-[#EEF0F5]">
                        <span className="font-code text-[#FF5A26] mr-2">{sub.num}</span>
                        {sub.name}
                      </h3>
                      <div className="font-code text-[12px] text-[#848D9C]">{sub.module}</div>
                    </div>
                  </div>
                </div>

                <p className="text-[14px] text-[#A8B0BE] leading-[1.6] mb-4">{sub.summary}</p>

                <ul className="space-y-2 pt-3 border-t border-[rgba(238,240,245,0.08)]">
                  {sub.items.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-[13px] text-[#EEF0F5]/90 leading-[1.5]">
                      <span className="font-code text-[#FF5A26] mt-0.5 select-none" aria-hidden="true">
                        –
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        {/* Enumerated Tool Surfaces */}
        <div className="grid grid-cols-1 lg:grid-cols-12 bg-[#101216]">
          <div className="lg:col-span-7 p-6 sm:p-8 lg:border-r border-b lg:border-b-0 border-[rgba(238,240,245,0.09)]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-[15px] font-medium text-[#EEF0F5]">
                22 canonical DAG tools
              </h3>
              <span className="font-code text-[12px] text-[#848D9C]">src/tools/registry.py</span>
            </div>
            <p className="text-[13px] text-[#848D9C] mb-4">
              Registered in ToolRegistry and auto-injected into the planner prompt block so tool schemas stay synchronized with code.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DAG_TOOLS.map((tool) => (
                <code
                  key={tool}
                  className="font-code text-[12px] px-2 py-1 rounded bg-[#171A20] border border-[rgba(238,240,245,0.09)] text-[#A8B0BE]"
                >
                  {tool}
                </code>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 p-6 sm:p-8">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-[15px] font-medium text-[#EEF0F5]">
                35 AgentHarness function schemas
              </h3>
              <span className="font-code text-[12px] text-[#848D9C]">src/core/harness.py</span>
            </div>
            <div className="space-y-3">
              {HARNESS_TOOL_GROUPS.map((g) => (
                <div
                  key={g.group}
                  className="p-3 rounded-lg bg-[#0A0B0D] border border-[rgba(238,240,245,0.08)]"
                >
                  <div className="text-[13px] font-medium text-[#EEF0F5] mb-1">{g.group}</div>
                  <div className="font-code text-[12px] text-[#848D9C] leading-[1.5]">{g.tools}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
