"use client";

const USE_CASES = [
  {
    num: "01",
    title: "Guarded codebase refactoring",
    command: "/harness refactor auth middleware and fix failing tests",
    copy: "Inspects AST signatures with CodeCompass, applies atomic multi_edit changes, runs pytest, and rolls back modified files from snapshots if assertions fail.",
  },
  {
    num: "02",
    title: "Local-first research synthesis",
    command: "/forge digest",
    copy: "Indexes repository docs and ingested papers into project-isolated ChromaDB collections using local 384-d ONNX embeddings.",
  },
  {
    num: "03",
    title: "Air-gapped Ollama automation",
    command: "APEX_SOVEREIGN=1 python main.py --tui",
    copy: "Switches DAG planning, AgentHarness coding, and local embeddings to Ollama (qwen2.5-coder + nomic-embed-text) when sensitive code cannot leave the machine.",
  },
];

export default function UseCasesSection() {
  return (
    <section
      id="applications"
      className="w-full bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
      aria-label="Primary Use Cases"
    >
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)]">
        <div className="p-6 sm:p-8 lg:p-10 border-b border-[rgba(238,240,245,0.09)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-[660px]">
            <div className="font-code text-[12px] text-[#848D9C] mb-2">
              <span className="text-[#FF5A26]">11</span> · Workflows
            </div>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#EEF0F5] tracking-[-0.02em]">
              Built for terminal engineering workflows
            </h2>
          </div>
          <p className="text-[14px] text-[#A8B0BE] max-w-[440px]">
            Practical entrypoints inside the Rich REPL and Textual Armory HUD.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[rgba(238,240,245,0.09)]">
          {USE_CASES.map((item) => (
            <div key={item.num} className="p-6 sm:p-8 bg-[#0A0B0D] flex flex-col justify-between gap-5">
              <div>
                <div className="font-code text-[12px] text-[#FF5A26] mb-3">{item.num}</div>
                <h3 className="text-[17px] font-medium text-[#EEF0F5] mb-2">{item.title}</h3>
                <p className="text-[14px] text-[#A8B0BE] leading-[1.6]">{item.copy}</p>
              </div>
              <pre className="font-code text-[12px] text-[#EEF0F5] bg-[#101216] border border-[rgba(238,240,245,0.09)] rounded-lg px-3 py-2.5 whitespace-pre-wrap break-words">
                <code>{item.command}</code>
              </pre>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
