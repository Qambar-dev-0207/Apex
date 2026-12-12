"use client";

const PRINCIPLES = [
  {
    num: "01",
    title: "Probe before mutating",
    module: "src/services/think_partner.py",
    summary:
      "When an objective is ambiguous, ThinkPartner and the Socratic critique pass surface unstated assumptions before running tools that modify workspace state.",
  },
  {
    num: "02",
    title: "Compile tasks into a DAG",
    module: "src/models/thinking_path.py",
    summary:
      "Multi-step requests are coerced into an acyclic ExecutionPlan where step dependencies (dep < step.id) are validated before parallel dispatch.",
  },
  {
    num: "03",
    title: "Snapshot before first write",
    module: "src/core/harness.py",
    summary:
      "AgentHarness saves pre-write backups to backups/harness_<ts>/ and rejects partial multi_edit batches or ambiguous edits before corrupting files.",
  },
];

export default function ManifestoSection() {
  return (
    <section
      id="manifesto"
      className="w-full bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
      aria-label="Design Principles"
    >
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)]">
        <div className="p-6 sm:p-8 lg:p-10 border-b border-[rgba(238,240,245,0.09)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-[660px]">
            <div className="font-code text-[12px] text-[#848D9C] mb-2">
              <span className="text-[#FF5A26]">02</span> · Design principles
            </div>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#EEF0F5] tracking-[-0.02em]">
              A prompt is the input, not the safety model
            </h2>
          </div>
          <p className="text-[14px] text-[#A8B0BE] max-w-[420px]">
            Reliable agent runs depend on what happens after parsing intent: dependency ordering, isolated file edits, and reversible state.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[rgba(238,240,245,0.09)]">
          {PRINCIPLES.map((item) => (
            <div key={item.num} className="p-6 sm:p-8 bg-[#0A0B0D] flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <span className="font-code text-[12px] text-[#FF5A26]">{item.num}</span>
                  <span className="font-code text-[12px] text-[#848D9C]">{item.module}</span>
                </div>
                <h3 className="text-[18px] font-medium text-[#EEF0F5] mb-2">{item.title}</h3>
                <p className="text-[14px] text-[#A8B0BE] leading-[1.6]">{item.summary}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
