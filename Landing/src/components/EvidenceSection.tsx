const LAB_ENTRIES = [
  {
    num: "ENTRY #01",
    date: "EVALUATIONS.MD + LOCAL RE-RUN",
    title: "Test suite & end-to-end verification",
    capture: "pytest: 470 / 473 passed (47 files, 10m 10s); local test_e2e_full_apex.py: 22 / 23 passed (test_mimo_client_construction failed expecting old default).",
    note: "self-authored suite, not a third-party benchmark",
  },
  {
    num: "ENTRY #02",
    date: "BENCHMARK_SELF.PY / WINDOWS 11",
    title: "Small-N coding & local memory checks",
    capture: "HumanEval-Lite: 5 / 5 (22 assertions). ChromaDB (384-d): Recall@3=1.0, MRR=1.0 (n=5). CodeCompass: 5.75 ms lookup. ResponseCache: 360.63 ms mean.",
    note: "n=5 queries / 5 tasks — zero external baseline",
  },
  {
    num: "ENTRY #03",
    date: "AGENTHARNESS LOCAL TRACE",
    title: "Path blocking & backup restore capture",
    capture: "Verified .env, .git/config, and ../ traversal rejections; injected SyntaxError in calc.py blocked done() and restored backup via shutil.copy2.",
    note: "covers tracked file tools only",
  },
];

const EVIDENCE_ROWS = [
  {
    metric: "Pytest repository suite",
    result: "470 / 473 passed (99.37%)",
    method: "python -m pytest tests/ across 47 test files (10m 10s)",
    sampleSize: "473 unit and integration tests",
    host: "Python 3.13 / Windows 11",
    caveat: "Self-authored unit/integration suite, not a live benchmark; local re-run of test_e2e_full_apex.py passed 22/23 (test_mimo_client_construction failed after default changed to qwen/qwen3.8-27b)",
  },
  {
    metric: "HumanEval-Lite coding check",
    result: "5 / 5 tasks passed",
    method: "Isolated Python subprocess assertions from benchmark_self.py",
    sampleSize: "5 canonical problems (22 assertions)",
    host: "Python 3.13 / Windows 11",
    caveat: "Small 5-task subset (Two Sum, Palindrome, Longest Substring, Merge Intervals, Binary Search); not full 164-task HumanEval",
  },
  {
    metric: "Semantic retrieval (ChromaDB)",
    result: "Recall@3 = 1.0, MRR = 1.0",
    method: "Paraphrase queries against ChromaDB PersistentClient (384-d ONNX)",
    sampleSize: "5 synthetic project-memory queries",
    host: "Python 3.13 / Windows 11",
    caveat: "Tiny self-authored corpus (n=5) with no external retrieval baseline",
  },
  {
    metric: "CodeCompass AST compression",
    result: "5.75 ms mean lookup, 668.80 ms cold build",
    method: "AST signature extraction vs raw source token size in code_compass.py",
    sampleSize: "APEX workspace (5 symbol queries)",
    host: "Python 3.13 / Windows 11",
    caveat: "Measures signature extraction ratio (5%–12% of raw file size), not downstream task accuracy",
  },
  {
    metric: "ResponseCache semantic lookup",
    result: "360.63 ms mean, 424.81 ms p95",
    method: "Cosine similarity lookup including local ONNX embedding pass",
    sampleSize: "50 lookup iterations",
    host: "Python 3.13 / Windows 11",
    caveat: "Measured against paraphrase hit and orthogonal miss pair; end-to-end tasks still take seconds on misses",
  },
  {
    metric: "Reflex regex pre-filter",
    result: "44.67 ms mean cold, 0.003 ms p95 warm",
    method: "time.perf_counter() over local regex matching (max 11,166.47 ms cold init)",
    sampleSize: "250 local pattern-match trials",
    host: "Python 3.13 / Windows 11",
    caveat: "Regex match latency only; skips LLM for trivial greetings/slash patterns and does not reflect multi-step LLM task latency",
  },
  {
    metric: "Sandbox & atomic edit guards",
    result: "Blocked .env, .git/config, ../ traversal; restored calc.py",
    method: "Harness unit tests + shutil.copy2 rollback check in test_e2e_full_apex.py",
    sampleSize: "Internal harness test cases",
    host: "Python 3.13 / Windows 11",
    caveat: "Covers AgentHarness file tools only; shell commands outside blocked-path checks and external network calls are not sandboxed",
  },
];

export default function EvidenceSection() {
  return (
    <section
      id="evidence"
      className="panel-paper w-full text-[#111111] border-b border-[rgba(17,17,17,0.16)]"
      aria-label="Evidence"
    >
      <div className="studio-container py-16 md:py-24">
        <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-8 gap-y-6 mb-10 items-end">
          <div className="col-span-4 md:col-span-8 lg:col-span-7">
            <div className="w-12 h-[2px] bg-[#111111] mb-4" aria-hidden="true" />
            <h2 className="font-display text-[clamp(32px,3.6vw,48px)] text-[#111111] mb-3">
              Evid<span className="italic text-[#B91C2E]">ence</span>
            </h2>
            <p className="font-prose text-[16.5px] text-[#33373E]">
              Lab-notebook captures from docs/EVALUATIONS.md and scratch/eval_results.json listed alongside exact sample sizes and caveats.
            </p>
          </div>
          <div className="col-span-4 md:col-span-8 lg:col-span-5 flex items-center lg:justify-end">
            <a
              href="https://github.com/Qambar-dev-0207/Apex/blob/main/docs/EVALUATIONS.md"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center min-h-[44px] px-5 ink-btn font-ui text-[14px] font-medium"
            >
              Read EVALUATIONS.md
            </a>
          </div>
        </div>

        {/* 3 Numbered Lab-Notebook Entries */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">
          {LAB_ENTRIES.map((entry) => (
            <article key={entry.num} className="ink-panel p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-[rgba(17,17,17,0.18)] pb-2.5 mb-3">
                  <span className="font-mono-label font-semibold text-[11px] bg-[#111111] text-[#F4F1EA] px-2 py-0.5 rounded-[3px]">
                    {entry.num}
                  </span>
                  <span className="font-mono-label text-[10.5px] text-[#525760]">
                    {entry.date}
                  </span>
                </div>
                <h3 className="font-display font-medium text-[19px] text-[#111111] mb-2.5">
                  {entry.title}
                </h3>
                <p className="font-terminal text-[12px] leading-[1.6] bg-[#111111] text-[#F4F1EA] p-3.5 rounded-[6px] mb-3">
                  {entry.capture}
                </p>
              </div>
              <p className="font-note text-[18px] text-[#B91C2E]">
                * {entry.note}
              </p>
            </article>
          ))}
        </div>

        {/* Ruled Evidence Ledger */}
        <div
          className="overflow-x-auto ink-panel"
          tabIndex={0}
          role="region"
          aria-label="Benchmarks and test evidence table"
        >
          <table className="w-full text-left border-collapse tabular-nums">
            <thead>
              <tr className="border-b-[1.5px] border-[#111111] ink-hatch">
                <th scope="col" className="py-3.5 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#111111] bg-[#F4F1EA]">
                  Metric
                </th>
                <th scope="col" className="py-3.5 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#111111] bg-[#F4F1EA]">
                  Observed
                </th>
                <th scope="col" className="py-3.5 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#111111] bg-[#F4F1EA]">
                  Method
                </th>
                <th scope="col" className="py-3.5 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#111111] bg-[#F4F1EA]">
                  Sample size
                </th>
                <th scope="col" className="py-3.5 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#111111] bg-[#F4F1EA]">
                  Host
                </th>
                <th scope="col" className="py-3.5 px-4 font-mono-label font-semibold text-[11.5px] uppercase text-[#111111] bg-[#F4F1EA]">
                  Caveat
                </th>
              </tr>
            </thead>
            <tbody>
              {EVIDENCE_ROWS.map((row) => (
                <tr
                  key={row.metric}
                  className="border-b border-[rgba(17,17,17,0.12)] last:border-b-0 align-top"
                >
                  <td className="py-3.5 px-4 font-ui font-medium text-[14px] text-[#111111]">
                    {row.metric}
                  </td>
                  <td className="py-3.5 px-4 font-terminal font-medium text-[13px] text-[#B91C2E]">
                    {row.result}
                  </td>
                  <td className="py-3.5 px-4 font-prose text-[14px] text-[#111111]">
                    {row.method}
                  </td>
                  <td className="py-3.5 px-4 font-ui text-[13.5px] text-[#525760]">
                    {row.sampleSize}
                  </td>
                  <td className="py-3.5 px-4 font-mono-label text-[11px] text-[#525760] whitespace-nowrap">
                    {row.host}
                  </td>
                  <td className="py-3.5 px-4 font-prose text-[14px] text-[#33373E]">
                    {row.caveat}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
