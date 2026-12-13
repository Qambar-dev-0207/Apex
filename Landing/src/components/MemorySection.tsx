export default function MemorySection() {
  return (
    <section
      id="memory"
      className="panel-paper w-full text-[#111111] border-b border-[rgba(17,17,17,0.16)]"
      aria-label="Memory"
    >
      <div className="studio-container py-16 md:py-24">
        <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-8 gap-y-6 mb-12 items-end">
          <div className="col-span-4 md:col-span-8 lg:col-span-6">
            <div className="w-12 h-[2px] bg-[#111111] mb-4" aria-hidden="true" />
            <h2 className="font-display text-[clamp(32px,3.6vw,48px)] text-[#111111]">
              Mem<span className="italic text-[#B91C2E]">ory</span>
            </h2>
          </div>
          <div className="col-span-4 md:col-span-8 lg:col-span-6">
            <p className="font-prose text-[16.5px] text-[#33373E]">
              APEX separates active session turns from persistent vector and AST retrieval so short-term conversation state and long-term codebase context never require cloud embeddings.
            </p>
          </div>
        </div>

        {/* Clean 6/6 Architectural Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-x-8 gap-y-8 mb-10">
          <div className="lg:col-span-6 border-t-[1.5px] border-[#111111] pt-6">
            <h3 className="font-display italic font-medium text-[22px] text-[#111111] mb-3">
              Working memory
            </h3>
            <p className="font-prose text-[16px] text-[#111111] mb-3">
              RedisManager stores active turns in Redis when available and falls back automatically to data/session_history.json with a 30-second retry cooldown, so Windows 11 users do not need a Redis daemon running.
            </p>
            <p className="font-prose text-[15px] text-[#525760]">
              When turns exceed APEX_HISTORY_CAP (default 20), older messages are summarized before being dropped.
            </p>
          </div>

          <div className="lg:col-span-6 border-t-[1.5px] border-[#111111] pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-display italic font-medium text-[22px] text-[#111111]">
                Persistent retrieval
              </h3>
              <span className="font-note text-[18px] text-[#B91C2E]">
                384-d local ONNX
              </span>
            </div>
            <p className="font-prose text-[16px] text-[#111111] mb-3">
              ChromaManager embeds project notes locally using ChromaDB’s default ONNX model (all-MiniLM-L6-v2, 384 dimensions) filtered by project_name, while CodeCompass extracts Python AST symbol signatures.
            </p>
            <p className="font-prose text-[15px] text-[#525760]">
              Measured on Windows 11 (scratch/eval_results.json): ResponseCache mean lookup{" "}
              <span className="tabular-nums font-semibold text-[#B91C2E]">360.63 ms</span> (
              <span className="tabular-nums">424.81 ms</span> p95, n=50); CodeCompass cold build{" "}
              <span className="tabular-nums font-semibold">668.80 ms</span> and mean symbol lookup{" "}
              <span className="tabular-nums font-semibold text-[#B91C2E]">5.75 ms</span>.
            </p>
          </div>
        </div>

        {/* Crisp Two-Part Memory Flow Schematic */}
        <div className="ink-panel p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-mono-label font-semibold text-[12px] uppercase text-[#111111]">
              Two-part memory flow into planning
            </h3>
            <span className="font-note text-[19px] text-[#B91C2E]">
              no cloud embeddings
            </span>
          </div>
          <div
            className="overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="Two-part memory flow diagram"
          >
            <svg
              viewBox="0 0 820 144"
              className="w-full min-w-[620px] h-auto block"
              role="img"
              aria-label="Diagram showing Working Memory (Redis or JSON fallback) and Persistent Retrieval (ChromaDB 384-d and CodeCompass AST) feeding into the Task Planner"
            >
              <rect x="16" y="16" width="250" height="44" rx="6" fill="#F4F1EA" stroke="#111111" strokeWidth="1.8" />
              <text x="141" y="36" textAnchor="middle" fill="#111111" fontSize="12" fontWeight="600" fontFamily="var(--font-mono), monospace">
                Working memory
              </text>
              <text x="141" y="52" textAnchor="middle" fill="#525760" fontSize="10.5" fontFamily="var(--font-body), sans-serif">
                Redis or data/session_history.json
              </text>

              <rect x="16" y="80" width="250" height="44" rx="6" fill="#F4F1EA" stroke="#111111" strokeWidth="1.8" />
              <text x="141" y="100" textAnchor="middle" fill="#111111" fontSize="12" fontWeight="600" fontFamily="var(--font-mono), monospace">
                Persistent retrieval
              </text>
              <text x="141" y="116" textAnchor="middle" fill="#525760" fontSize="10.5" fontFamily="var(--font-body), sans-serif">
                ChromaDB (384-d ONNX) + CodeCompass AST
              </text>

              <path d="M 266 38 C 325 38, 325 68, 376 68" fill="none" stroke="#111111" strokeWidth="2" strokeLinecap="round" />
              <path d="M 266 102 C 325 102, 325 72, 376 72" fill="none" stroke="#111111" strokeWidth="2" strokeLinecap="round" />
              <polygon points="380,70 370,64 370,76" fill="#111111" />

              <rect x="380" y="42" width="220" height="56" rx="6" fill="#111111" stroke="#111111" strokeWidth="1.8" />
              <text x="490" y="66" textAnchor="middle" fill="#F4F1EA" fontSize="12.5" fontWeight="600" fontFamily="var(--font-mono), monospace">
                Task graph planner
              </text>
              <text x="490" y="84" textAnchor="middle" fill="#D2D6DC" fontSize="10.5" fontFamily="var(--font-body), sans-serif">
                Project-isolated prompt context
              </text>

              <line x1="600" y1="70" x2="652" y2="70" stroke="#B91C2E" strokeWidth="2.25" strokeLinecap="round" />
              <polygon points="660,70 649,64 649,76" fill="#B91C2E" />

              <rect x="660" y="48" width="144" height="44" rx="6" fill="#F4F1EA" stroke="#B91C2E" strokeWidth="2.2" />
              <text x="732" y="75" textAnchor="middle" fill="#B91C2E" fontSize="12.5" fontWeight="600" fontFamily="var(--font-mono), monospace">
                ExecutionPlan
              </text>
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}
