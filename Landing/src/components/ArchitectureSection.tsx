const TIERS = [
  {
    tier: "Tier 1: Cognition",
    job: "Filters trivial prompts locally, builds acyclic task graphs, runs assumption-probing critique, and estimates interaction load.",
    components: "Reflex router, ThinkingPath DAG planner, ThinkPartner, GeniusMode critique, Cognitive load tracker",
  },
  {
    tier: "Tier 2: Persistence",
    job: "Maintains working session state with local disk fallback, summarizes long histories, caches semantic queries, and isolates project memory.",
    components: "RedisManager (with JSON fallback), ChromaManager, ResponseCache, CodeCompass AST index, WorkspaceManager",
  },
  {
    tier: "Tier 3: Execution",
    job: "Runs independent task graph steps concurrently, isolates generated code in sandboxes, handles fallback models, and coordinates multi-agent blackboards.",
    components: "ParallelExecutor TaskGroup, SandboxExecutor, TertiaryReasoningClient, CodingPipeline, ResponseAssembler, Swarm",
  },
  {
    tier: "Tier 4: Sensory & evolution",
    job: "Monitors host CPU and memory load, logs SQLite spend telemetry, extracts screen and audio context, and executes guarded multi-file edits with rollback.",
    components: "AgentHarness (35 tools), SelfEvolver & KnowledgeForge, HardwareMonitor, Telemetry, Retina vision, Armory HUD",
  },
];

const REAL_LAYERS = [
  { id: "L1", name: "Reflex and intent router", job: "Local regex and embedding pre-filter", module: "src/core/reflex.py" },
  { id: "L3", name: "ThinkingPath orchestrator", job: "Dependency-ordered task graph planner", module: "src/models/thinking_path.py" },
  { id: "L14", name: "Socratic reasoning gate", job: "Surfaces unstated assumptions before execution", module: "src/services/think_partner.py" },
  { id: "L17", name: "Proactive ThinkPartner", job: "Six collaborative planning and debate modes", module: "src/services/think_partner.py" },
  { id: "L18", name: "Steelman and Genius critique", job: "Adversarial counter-argument review pass", module: "src/services/genius_mode.py" },
  { id: "L22", name: "Emotional core and load", job: "Adjusts response density to session cadence", module: "src/services/cognitive.py" },
  { id: "L2", name: "Hybrid memory manager", job: "Session history plus semantic vector store", module: "src/services/memory.py" },
  { id: "L9", name: "Summarize-before-drop", job: "Compresses older turns past history cap", module: "src/services/memory.py" },
  { id: "L10", name: "Knowledge graph map", job: "Links entities and decisions in JSON", module: "src/services/cognitive_graph.py" },
  { id: "L12", name: "Semantic response cache", job: "Cosine cache skipping duplicate LLM calls", module: "src/services/memory.py" },
  { id: "L13", name: "AST Code Compass", job: "Extracts compact Python and code symbol maps", module: "src/services/code_compass.py" },
  { id: "L24", name: "Workspace isolation", job: "Scopes memories and directives per project", module: "src/tools/workspace.py" },
  { id: "L4", name: "Parallel TaskGroup executor", job: "Runs independent graph branches concurrently", module: "src/routers/router.py" },
  { id: "L5B", name: "Isolated code sandbox", job: "Timeout-limited subprocess code execution", module: "src/tools/sandbox.py" },
  { id: "L6", name: "3-tier brain failover", job: "Retries failed plans via OpenRouter fallback", module: "src/models/fallback_path.py" },
  { id: "L7", name: "3-stage coding pipeline", job: "Spec, implementation, and LLM test validation", module: "src/services/coding.py" },
  { id: "L8", name: "Response assembler", job: "Formats tree views, diffs, and vitals", module: "src/services/delivery.py" },
  { id: "L10B", name: "Multi-agent swarm", job: "Coordinator and specialists sharing a blackboard", module: "src/services/swarm.py" },
  { id: "L20", name: "SelfEvolver and KnowledgeForge", job: "Paper ingestion and gated proposal queue", module: "src/services/self_evolution.py" },
  { id: "L21", name: "Autonomous AgentHarness", job: "35-tool loop with backups and rollback", module: "src/core/harness.py" },
  { id: "L11", name: "Hardware monitor", job: "Reads host CPU, RAM, and GPU load", module: "src/tools/hardware.py" },
  { id: "L15", name: "SQLite telemetry", job: "Tracks token counts, USD spend, and tool status", module: "src/core/telemetry.py" },
  { id: "L16", name: "Retina vision and audio", job: "OCR, image Q&A, and Whisper transcription", module: "src/tools/vision.py" },
  { id: "L19", name: "TimeContext, hooks, and mascot", job: "Session hooks, time prefix, and pixel sprite", module: "src/core/time_context.py" },
];

export default function ArchitectureSection() {
  return (
    <section
      id="architecture"
      className="panel-paper w-full text-[#111111] border-b border-[rgba(17,17,17,0.16)]"
      aria-label="Architecture"
    >
      <div className="studio-container py-16 md:py-24">
        <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-8 gap-y-10 mb-14">
          {/* Cols 1-4: Clean Editorial Intro */}
          <div className="col-span-4 md:col-span-8 lg:col-span-4">
            <div className="w-12 h-[2px] bg-[#111111] mb-4" aria-hidden="true" />
            <h2 className="font-display text-[clamp(32px,3.6vw,48px)] text-[#111111] mb-4">
              Architec<span className="italic text-[#B91C2E]">ture</span>
            </h2>
            <p className="font-prose text-[16.5px] text-[#111111] mb-3">
              APEX is organized into four runtime tiers and 24 mapped Python modules registered in src/ui/layers.py.
            </p>
            <p className="font-prose text-[15px] text-[#525760]">
              Historical docs number layers L1 through L24 while omitting L5 and adding L5B and L10B; the ledger below lists all 24 active modules.
            </p>
          </div>

          {/* Cols 5-12: Clean Ruled Four-Tier Stack */}
          <div className="col-span-4 md:col-span-8 lg:col-span-8 border-t-[1.5px] border-[#111111]">
            {TIERS.map((item) => (
              <div
                key={item.tier}
                className="py-6 border-b border-[rgba(17,17,17,0.16)] grid grid-cols-1 md:grid-cols-12 gap-4"
              >
                <div className="md:col-span-4">
                  <h3 className="font-display italic font-medium text-[20px] text-[#111111]">
                    {item.tier}
                  </h3>
                </div>
                <div className="md:col-span-8 space-y-2">
                  <p className="font-prose text-[15.5px] text-[#111111]">{item.job}</p>
                  <p className="font-mono-label text-[12px] text-[#525760]">{item.components}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Clean 24-row Ruled Notebook Table */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-mono-label font-semibold text-[13px] uppercase text-[#111111]">
              Module inventory — src/ui/layers.py
            </h3>
            <span className="font-note text-[19px] text-[#B91C2E]">
              24 registered Python files
            </span>
          </div>
          <div
            className="overflow-x-auto ink-panel"
            tabIndex={0}
            role="region"
            aria-label="Module inventory table"
          >
            <table className="w-full text-left border-collapse tabular-nums">
              <thead>
                <tr className="border-b-[1.5px] border-[#111111] ink-hatch">
                  <th scope="col" className="py-3 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#111111] bg-[#F4F1EA]">
                    Layer
                  </th>
                  <th scope="col" className="py-3 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#111111] bg-[#F4F1EA]">
                    Subsystem
                  </th>
                  <th scope="col" className="py-3 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#111111] bg-[#F4F1EA]">
                    What it does
                  </th>
                  <th scope="col" className="py-3 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#111111] bg-[#F4F1EA]">
                    Module path
                  </th>
                </tr>
              </thead>
              <tbody>
                {REAL_LAYERS.map((layer) => (
                  <tr
                    key={layer.id}
                    className="border-b border-[rgba(17,17,17,0.12)] last:border-b-0"
                  >
                    <td className="py-2.5 px-4 font-mono-label font-semibold text-[12px] text-[#B91C2E] whitespace-nowrap">
                      {layer.id}
                    </td>
                    <td className="py-2.5 px-4 font-ui font-medium text-[14px] text-[#111111] whitespace-nowrap">
                      {layer.name}
                    </td>
                    <td className="py-2.5 px-4 font-prose text-[14.5px] text-[#33373E]">
                      {layer.job}
                    </td>
                    <td className="py-2.5 px-4 font-terminal text-[12.5px] text-[#525760] whitespace-nowrap">
                      {layer.module}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
