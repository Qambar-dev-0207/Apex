"use client";

import { useState } from "react";
import { ArrowUpRight, Check, Copy } from "lucide-react";
import ApexMascot from "./ApexMascot";

const INSTALL_STEPS = `git clone https://github.com/Qambar-dev-0207/Apex.git
cd Apex
python -m venv .venv
pip install -r requirements.txt

# Option A: Cloud-hybrid (copy .env.example -> .env and add API keys)
python main.py --tui

# Option B: Fully offline via Ollama (qwen2.5-coder + nomic-embed-text)
APEX_SOVEREIGN=1 python main.py --tui`;

export default function FinalCTA() {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_STEPS);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      id="quickstart"
      className="w-full bg-[#0A0B0D]"
      aria-label="Local Quickstart"
    >
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)]">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Setup Instructions */}
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 lg:border-r border-b lg:border-b-0 border-[rgba(238,240,245,0.09)]">
            <div className="font-code text-[12px] text-[#848D9C] mb-2">
              <span className="text-[#FF5A26]">12</span> · Quickstart
            </div>
            <h2 className="text-2xl sm:text-3xl font-medium text-[#EEF0F5] tracking-[-0.02em] mb-3">
              Clone and run APEX in two minutes
            </h2>
            <p className="text-[14px] text-[#A8B0BE] leading-[1.6] max-w-[56ch] mb-6">
              Requires Python 3.10+. Works on Windows 11, macOS, and Linux without a Redis daemon thanks to automatic local JSON session persistence.
            </p>

            <div className="rounded-xl bg-[#101216] border border-[rgba(238,240,245,0.1)] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[rgba(238,240,245,0.09)] flex items-center justify-between">
                <span className="font-code text-[12px] text-[#848D9C]">Terminal setup</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[12px] font-code text-[#A8B0BE] hover:text-[#EEF0F5] hover:bg-[#171A20] transition-colors duration-150 cursor-pointer"
                  aria-label="Copy setup script"
                >
                  {copied ? (
                    <>
                      <Check size={13} strokeWidth={1.5} className="text-[#4CC38A]" aria-hidden="true" />
                      <span className="text-[#4CC38A]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={13} strokeWidth={1.5} aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 font-code text-[13px] leading-[1.65] text-[#EEF0F5] overflow-x-auto">
                <code>{INSTALL_STEPS}</code>
              </pre>
            </div>
          </div>

          {/* Right: Mascot Signature + Direct Repo Links */}
          <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 bg-[#101216] flex flex-col justify-between gap-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-[18px] font-medium text-[#EEF0F5] mb-2">
                  Inspect the source &amp; benchmarks
                </h3>
                <p className="text-[14px] text-[#A8B0BE] leading-[1.6]">
                  Explore the DAG planner, AgentHarness rollback implementation, and full evaluation script directly in the repository.
                </p>
              </div>
              <div className="shrink-0 p-2 rounded-xl bg-[#0A0B0D] border border-[rgba(238,240,245,0.09)]">
                <ApexMascot
                  variant="hero"
                  height={72}
                  animateIdle={false}
                  alt="APEX robot mascot"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <a
                href="https://github.com/Qambar-dev-0207/Apex"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between w-full h-11 px-4 rounded-lg bg-[#EEF0F5] hover:bg-white text-[#0A0B0D] text-[14px] font-medium transition-colors duration-150"
              >
                <span>Open GitHub repository</span>
                <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </a>

              <a
                href="https://github.com/Qambar-dev-0207/Apex/blob/main/docs/EVALUATIONS.md"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between w-full h-11 px-4 rounded-lg bg-[#171A20] hover:bg-[#1E222A] border border-[rgba(238,240,245,0.12)] text-[#EEF0F5] text-[14px] font-medium transition-colors duration-150"
              >
                <span>Read docs/EVALUATIONS.md</span>
                <ArrowUpRight size={16} strokeWidth={1.5} className="text-[#848D9C]" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
