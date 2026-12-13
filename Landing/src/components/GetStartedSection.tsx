"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { Doodle } from "./DoodleSprite";

const STEP_TABS = [
  {
    id: "clone",
    label: "1. Clone",
    cmd: "git clone https://github.com/Qambar-dev-0207/Apex.git && cd Apex",
    note: "Pulls the full Python agent framework, harness, and test suite.",
  },
  {
    id: "install",
    label: "2. Install",
    cmd: "pip install -r requirements.txt",
    note: "Installs AgentHarness, ChromaDB local ONNX embedder, and Rich/Textual.",
  },
  {
    id: "run",
    label: "3. Run --tui",
    cmd: "# Hybrid (GEMINI_API_KEY + GROQ_API_KEY in .env)\npython main.py --tui\n\n# Offline local Ollama\nAPEX_SOVEREIGN=1 python main.py --tui",
    note: "Launches the interactive terminal HUD with live file backup recovery.",
  },
];

export default function GetStartedSection() {
  const [tabIdx, setTabIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  const currentTab = STEP_TABS[tabIdx];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentTab.cmd);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      id="get-started"
      className="panel-paper w-full text-[#111111]"
      aria-label="Get started"
    >
      <div className="studio-container py-16 md:py-24">
        <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-8 gap-y-10">
          {/* Cols 1-5: Prerequisites */}
          <div className="col-span-4 md:col-span-8 lg:col-span-5 space-y-6">
            <div>
              <div className="w-12 h-[2px] bg-[#111111] mb-4" aria-hidden="true" />
              <h2 className="font-display text-[clamp(32px,3.6vw,48px)] text-[#111111] mb-3">
                Get <span className="italic text-[#B91C2E]">started</span>
              </h2>
              <p className="font-prose text-[16.5px] text-[#33373E]">
                Clone the repository and launch either the Rich terminal prompt or the full-screen Textual HUD.
              </p>
            </div>

            <div className="border-t-[1.5px] border-[#111111] pt-5 space-y-4">
              <h3 className="font-mono-label font-semibold text-[12.5px] uppercase text-[#111111]">
                Prerequisites
              </h3>
              <dl className="space-y-3 text-[15px]">
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-b border-[rgba(17,17,17,0.14)] pb-2.5">
                  <dt className="font-ui font-medium text-[#111111]">Python</dt>
                  <dd className="font-ui text-[#525760]">3.10+ (tested on Python 3.13)</dd>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-b border-[rgba(17,17,17,0.14)] pb-2.5">
                  <dt className="font-ui font-medium text-[#111111]">Session store</dt>
                  <dd className="font-ui text-[#525760]">Redis optional; falls back to local JSON</dd>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1 border-b border-[rgba(17,17,17,0.14)] pb-2.5">
                  <dt className="font-ui font-medium text-[#111111]">Vector store</dt>
                  <dd className="font-ui text-[#525760]">ChromaDB local persistent storage</dd>
                </div>
                <div className="flex flex-col sm:flex-row sm:justify-between gap-1">
                  <dt className="font-ui font-medium text-[#111111]">Tested OS</dt>
                  <dd className="font-ui text-[#525760]">Windows 11 (UTF-8 console recommended)</dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <a
                href="https://github.com/Qambar-dev-0207/Apex/blob/main/README.md"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-[44px] px-3.5 ink-btn font-mono-label text-[12px] font-medium"
              >
                README.md
              </a>
              <a
                href="https://github.com/Qambar-dev-0207/Apex/blob/main/docs/ARCHITECTURE.md"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-[44px] px-3.5 ink-btn font-mono-label text-[12px] font-medium"
              >
                ARCHITECTURE.md
              </a>
              <a
                href="https://github.com/Qambar-dev-0207/Apex/blob/main/docs/EVALUATIONS.md"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-[44px] px-3.5 ink-btn font-mono-label text-[12px] font-medium"
              >
                EVALUATIONS.md
              </a>
            </div>
          </div>

          {/* Cols 7-12: Tabbed Setup Terminal + Closing CTA */}
          <div className="col-span-4 md:col-span-8 lg:col-start-7 lg:col-span-6 space-y-6">
            <div className="ink-panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(17,17,17,0.16)] pb-3 mb-4">
                <div
                  className="flex flex-wrap gap-1.5"
                  role="tablist"
                  aria-label="Setup step tabs"
                >
                  {STEP_TABS.map((t, idx) => {
                    const active = idx === tabIdx;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setTabIdx(idx);
                          setCopied(false);
                        }}
                        className={`min-h-[44px] px-3 rounded-[4px] border font-mono-label text-[11.5px] font-medium cursor-pointer ${
                          active
                            ? "bg-[#111111] text-[#F4F1EA] border-[#111111]"
                            : "bg-[#F4F1EA] text-[#111111] border-[rgba(17,17,17,0.24)] hover:border-[#111111]"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3 ink-btn font-mono-label text-[11.5px] font-medium cursor-pointer"
                  aria-label="Copy setup command"
                >
                  {copied ? (
                    <>
                      <Doodle id="doodle-hand-tick" className="w-4 h-4 text-[#B91C2E]" />
                      <span className="font-note text-[18px] text-[#B91C2E]">
                        copied!
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} strokeWidth={2} aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <pre
                className="panel-ink p-4 rounded-[6px] font-terminal text-[13px] leading-[1.65] bg-[#111111] text-[#F4F1EA] overflow-x-auto mb-3"
                tabIndex={0}
                aria-label="Setup terminal command"
              >
                <code>{currentTab.cmd}</code>
              </pre>

              <p className="font-prose text-[14.5px] text-[#525760]">
                {currentTab.note}
              </p>
            </div>

            <div className="ink-panel p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-display font-medium text-[22px] text-[#111111]">
                  Inspect the source code
                </p>
                <p className="font-note text-[19px] text-[#B91C2E]">
                  every layer is on GitHub
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Doodle
                  id="doodle-arrow-loop"
                  className="hidden sm:block w-14 h-9 text-[#B91C2E] -rotate-6"
                />
                <a
                  href="https://github.com/Qambar-dev-0207/Apex"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center min-h-[44px] px-5 ink-btn-primary font-ui text-[14px] font-medium"
                >
                  Open repo
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
