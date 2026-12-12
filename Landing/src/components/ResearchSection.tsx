"use client";

import { useState } from "react";

const RESEARCH_STAGES = [
  {
    step: "01",
    name: "Source",
    tag: "Web, arXiv & workspace intake",
    module: "src/tools/web_search.py · src/services/knowledge_forge/forge.py",
    body: "Collects local repository modules, documentation files, and optional arXiv or web search results into a structured ingestion queue.",
  },
  {
    step: "02",
    name: "Ingest",
    tag: "AST signature extraction",
    module: "src/services/code_compass.py",
    body: "CodeCompass extracts Python classes, function signatures, and module structure so prompts receive 5%–12% of raw source size instead of full files.",
  },
  {
    step: "03",
    name: "Connect",
    tag: "Project-isolated ChromaDB storage",
    module: "src/services/memory.py",
    body: "Stores parsed digests and technical notes in ChromaDB with project_name metadata filtering to prevent cross-project context bleeding.",
  },
  {
    step: "04",
    name: "Retrieve",
    tag: "Prefetch injection",
    module: "src/core/reflex.py",
    body: "Injects matching AST signatures and project memory chunks in parallel while the planner parses user intent.",
  },
];

export default function ResearchSection() {
  const [activeStage, setActiveStage] = useState(0);
  const current = RESEARCH_STAGES[activeStage];

  return (
    <section
      id="research"
      className="w-full bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
      aria-label="KnowledgeForge Research Pipeline"
    >
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)]">
        <div className="p-6 sm:p-8 lg:p-10 border-b border-[rgba(238,240,245,0.09)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-[660px]">
            <div className="font-code text-[12px] text-[#848D9C] mb-2">
              <span className="text-[#FF5A26]">09</span> · KnowledgeForge
            </div>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#EEF0F5] tracking-[-0.02em]">
              Turn local codebases and papers into queryable context
            </h2>
          </div>
          <p className="text-[14px] text-[#A8B0BE] max-w-[440px]">
            KnowledgeForge pairs AST signature indexing with ChromaDB retrieval so agents pull only relevant specifications into context.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-b border-[rgba(238,240,245,0.09)] divide-y sm:divide-y-0 sm:divide-x divide-[rgba(238,240,245,0.09)]" role="tablist">
          {RESEARCH_STAGES.map((stg, idx) => {
            const isSelected = activeStage === idx;
            return (
              <button
                key={stg.step}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveStage(idx)}
                className={`p-6 text-left transition-colors duration-150 cursor-pointer ${
                  isSelected ? "bg-[#171A20]" : "bg-[#0A0B0D] hover:bg-[#101216]"
                }`}
              >
                <div className={`font-code text-[12px] mb-2 ${isSelected ? "text-[#FF5A26]" : "text-[#848D9C]"}`}>
                  {stg.step}
                </div>
                <div className="text-[16px] font-medium text-[#EEF0F5] mb-1">{stg.name}</div>
                <div className="text-[13px] text-[#848D9C]">{stg.tag}</div>
              </button>
            );
          })}
        </div>

        <div className="p-6 sm:p-8 bg-[#101216] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="max-w-[740px]">
            <div className="font-code text-[12px] text-[#848D9C] mb-1">{current.module}</div>
            <p className="text-[14px] text-[#EEF0F5] leading-[1.6]">{current.body}</p>
          </div>
          <span className="font-code text-[12px] text-[#A8B0BE] shrink-0">
            Command: /forge digest
          </span>
        </div>
      </div>
    </section>
  );
}
