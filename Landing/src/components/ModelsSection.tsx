const MODEL_ROWS = [
  {
    model: "gemini-3.8-flash",
    handles: "Task graph planning, input classification, vision OCR, and CodingPipeline test generation",
    runsWhere: "Google Gemini API (cloud)",
    leavesDevice: "Yes — sends prompt, AST signatures, or image bytes",
  },
  {
    model: "qwen/qwen3.8-27b",
    handles: "Default coding implementation and AgentHarness tool-calling loop",
    runsWhere: "Groq API default (mimo-v2.5-pro via Xiaomi API if USE_XIAOMI_MIMO=1)",
    leavesDevice: "Yes — sends target file slices and tool outputs",
  },
  {
    model: "openai/gpt-oss-20b",
    handles: "Fast conversational responses and AgentHarness fallback",
    runsWhere: "Groq API (cloud)",
    leavesDevice: "Yes — sends conversational turn context",
  },
  {
    model: "inclusionai/ring-2.6-1t:free / openai/gpt-oss-120b:free",
    handles: "Tertiary task-graph and critique failover when primary APIs fail or hit rate limits",
    runsWhere: "OpenRouter API (cloud)",
    leavesDevice: "Yes — only invoked on primary provider failure",
  },
  {
    model: "qwen2.5-coder:latest, nomic-embed-text:latest, llava:latest",
    handles: "Full offline planning, tool calls, embeddings, and vision when local mode is active",
    runsWhere: "Local Ollama (http://localhost:11434)",
    leavesDevice: "No — stays on your machine",
  },
];

export default function ModelsSection() {
  return (
    <section
      id="models"
      className="panel-paper w-full text-[#111111] border-b border-[rgba(17,17,17,0.16)]"
      aria-label="Models and data"
    >
      <div className="studio-container py-16 md:py-24">
        <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-8 gap-y-6 mb-10 items-end">
          <div className="col-span-4 md:col-span-8 lg:col-span-6">
            <div className="w-12 h-[2px] bg-[#111111] mb-4" aria-hidden="true" />
            <h2 className="font-display text-[clamp(32px,3.6vw,48px)] text-[#111111]">
              Models &amp; <span className="italic text-[#B91C2E]">data</span>
            </h2>
          </div>
          <div className="col-span-4 md:col-span-8 lg:col-span-6">
            <p className="font-prose text-[16.5px] text-[#33373E]">
              By default, APEX routes planning and tool loops to hosted APIs while keeping embeddings, session history fallback, and file checkpoints on your disk.
            </p>
          </div>
        </div>

        {/* Crisp Architectural SVG Router Flowchart */}
        <div className="ink-panel p-6 mb-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <span className="font-mono-label font-semibold text-[12px] uppercase text-[#111111]">
              Router decision flowchart — src/routers/router.py
            </span>
            <span className="font-note text-[19px] text-[#B91C2E]">
              dashed = pending / solid = committed route
            </span>
          </div>

          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Task router decision diagram">
            <svg
              viewBox="0 0 860 190"
              className="w-full min-w-[680px] h-auto block"
              role="img"
              aria-label="Routing diagram from Task Node to Router splitting into Local Ollama models (when APEX_LOCAL or reflex matches) and Cloud models (Gemini planner, Groq coder, OpenRouter fallback)"
            >
              <path d="M 188 95 L 286 95" fill="none" stroke="#111111" strokeWidth="2" strokeLinecap="round" />
              <polygon points="292,95 282,89 282,101" fill="#111111" />

              <path d="M 432 82 C 480 82, 480 42, 540 42" fill="none" stroke="#7B8089" strokeWidth="2" strokeDasharray="6 4" strokeLinecap="round" />
              <polygon points="545,42 535,36 535,48" fill="#7B8089" />

              <path d="M 432 108 C 480 108, 480 144, 540 144" fill="none" stroke="#111111" strokeWidth="2.5" strokeLinecap="round" />
              <polygon points="545,144 535,138 535,150" fill="#111111" />

              <rect x="20" y="66" width="168" height="58" rx="6" fill="#F4F1EA" stroke="#111111" strokeWidth="1.8" />
              <text x="104" y="90" textAnchor="middle" fill="#111111" fontSize="12" fontWeight="600" fontFamily="var(--font-mono), monospace">
                TASK NODE
              </text>
              <text x="104" y="109" textAnchor="middle" fill="#525760" fontSize="10.5" fontFamily="var(--font-body), sans-serif">
                intent + AST context
              </text>

              <rect x="292" y="62" width="140" height="64" rx="6" fill="#111111" stroke="#111111" strokeWidth="1.8" />
              <text x="362" y="90" textAnchor="middle" fill="#F4F1EA" fontSize="12.5" fontWeight="600" fontFamily="var(--font-mono), monospace">
                ROUTER
              </text>
              <text x="362" y="110" textAnchor="middle" fill="#D2D6DC" fontSize="10.5" fontFamily="var(--font-body), sans-serif">
                reflex / flag / fallback
              </text>

              <rect x="545" y="16" width="290" height="54" rx="6" fill="#F4F1EA" stroke="#7B8089" strokeWidth="1.8" strokeDasharray="6 4" />
              <text x="690" y="39" textAnchor="middle" fill="#111111" fontSize="12" fontWeight="600" fontFamily="var(--font-mono), monospace">
                LOCAL OLLAMA + CHROMA (OFFLINE)
              </text>
              <text x="690" y="57" textAnchor="middle" fill="#525760" fontSize="10.5" fontFamily="var(--font-body), sans-serif">
                qwen2.5-coder + nomic-embed + llava
              </text>

              <text x="485" y="25" textAnchor="middle" fill="#B91C2E" fontSize="13.5" fontFamily="var(--font-note), cursive">
                if APEX_LOCAL=1
              </text>

              <rect x="545" y="118" width="290" height="56" rx="6" fill="#111111" stroke="#111111" strokeWidth="1.8" />
              <text x="690" y="142" textAnchor="middle" fill="#F4F1EA" fontSize="12" fontWeight="600" fontFamily="var(--font-mono), monospace">
                CLOUD MODELS (DEFAULT HYBRID)
              </text>
              <text x="690" y="160" textAnchor="middle" fill="#D2D6DC" fontSize="10.5" fontFamily="var(--font-body), sans-serif">
                gemini-3.8-flash / qwen3.8-27b / gpt-oss-20b
              </text>

              <text x="475" y="172" textAnchor="middle" fill="#33373E" fontSize="12.5" fontFamily="var(--font-display), Georgia, serif" fontStyle="italic">
                sends slice, keeps disk local
              </text>
            </svg>
          </div>
        </div>

        {/* Obsidian Dark Ink Routing Table */}
        <div className="panel-ink ink-slab shadow-[4px_4px_0_#33373E] mb-8 overflow-hidden">
          <div
            className="overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label="Models and data routing table"
          >
            <table className="w-full text-left border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[rgba(244,241,234,0.22)]">
                  <th scope="col" className="py-3.5 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#F4F1EA]">
                    Model
                  </th>
                  <th scope="col" className="py-3.5 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#F4F1EA]">
                    Handles
                  </th>
                  <th scope="col" className="py-3.5 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#F4F1EA]">
                    Runs where
                  </th>
                  <th scope="col" className="py-3.5 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#F4F1EA]">
                    Leaves your machine?
                  </th>
                </tr>
              </thead>
              <tbody>
                {MODEL_ROWS.map((row) => (
                  <tr
                    key={row.model}
                    className="border-b border-[rgba(244,241,234,0.12)] last:border-b-0"
                  >
                    <td className="py-3.5 px-4 font-terminal font-medium text-[13px] text-[#F4F1EA] whitespace-nowrap">
                      {row.model}
                    </td>
                    <td className="py-3.5 px-4 font-prose text-[14.5px] text-[#F4F1EA]">
                      {row.handles}
                    </td>
                    <td className="py-3.5 px-4 font-ui text-[13.5px] text-[#D2D6DC]">
                      {row.runsWhere}
                    </td>
                    <td className="py-3.5 px-4 font-ui text-[13.5px] text-[#F4F1EA]">
                      {row.leavesDevice.startsWith("No") ? (
                        <span className="inline-block bg-[#F4F1EA] text-[#111111] px-2 py-0.5 rounded-[4px] font-mono-label text-[11px] font-semibold">
                          {row.leavesDevice}
                        </span>
                      ) : (
                        row.leavesDevice
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Clean Local-Only Mode Callout */}
        <div className="ink-panel p-6 grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-6 gap-y-4">
          <div className="col-span-4 md:col-span-8 lg:col-span-4">
            <h3 className="font-mono-label font-semibold text-[12.5px] uppercase text-[#111111] mb-2">
              Local-only mode &amp; limits
            </h3>
            <p className="inline-block bg-[#111111] text-[#F4F1EA] px-2.5 py-1 rounded-[4px] font-terminal text-[12.5px]">
              APEX_SOVEREIGN=1 or APEX_LOCAL=1
            </p>
          </div>
          <div className="col-span-4 md:col-span-8 lg:col-span-8 space-y-2">
            <p className="font-prose text-[15.5px] text-[#111111]">
              Setting either flag routes task-graph planning, tool calls, embeddings, and vision through OllamaClient on localhost:11434 so prompts and code never leave your machine.
            </p>
            <p className="font-prose text-[14.5px] text-[#525760]">
              Limits: Ollama must be installed with local weights pulled in advance; smaller local models produce less reliable multi-step tool arguments and task graphs than hosted models, and web-search tools stay offline without external keys. Note also that gemini-3.8-flash is the literal string configured in src/models/thinking_path.py.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
