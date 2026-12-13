import HeroSwarmGate from "./HeroSwarmGate";
import HeroCopyButton from "./HeroCopyButton";
import LiveRunTape from "./LiveRunTape";

const INSTALL_COMMAND =
  "git clone https://github.com/Qambar-dev-0207/Apex.git && cd Apex && pip install -r requirements.txt && python main.py --tui";

export default function HeroSection() {
  return (
    <section
      id="hero"
      className="panel-paper relative w-full text-[#111111] border-b border-[rgba(17,17,17,0.16)]"
      aria-label="APEX overview"
    >
      {/* Subtle architectural folio header rule */}
      <div className="studio-container pt-4 sm:pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[rgba(17,17,17,0.16)] font-mono-label text-[11px] uppercase text-[#525760]">
          <span>Local-first multi-agent Python framework</span>
          <span>Python 3.10+ · MIT License</span>
        </div>
      </div>

      {/* Main 1440x900 Asymmetric Editorial Spread: Left 5 cols = Typography + Actions + CLI, Right 7 cols = Live Proof */}
      <div className="studio-container py-8 sm:py-12">
        <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-8 gap-y-8 items-start">
          {/* Left 5: Editorial Headline, Prose Definition, CTAs, CLI Strip (no boxed chaos) */}
          <div className="col-span-4 md:col-span-8 lg:col-span-5 flex flex-col gap-5">
            <h1 className="font-display text-[clamp(38px,4.2vw,60px)] leading-[1.0] tracking-[-0.02em] text-[#111111] text-balance">
              An agent framework that checks its work and{" "}
              <span className="relative inline-block italic text-[#B91C2E]">
                undoes
                <svg
                  viewBox="0 0 120 12"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="ink-draw-on pointer-events-none absolute -bottom-1.5 left-0 w-full h-3 text-[#B91C2E]"
                >
                  <path
                    d="M2 7 Q30 2 60 7 T118 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>{" "}
              its mistakes.
            </h1>

            <p className="font-prose text-[16px] sm:text-[17px] text-[#33373E] min-h-[84px] sm:min-h-[80px]">
              APEX plans a task as a graph of dependent steps, runs it across local and cloud models, verifies each result, and restores your files to the last good checkpoint when a step fails.
            </p>

            {/* Clean Primary & Secondary CTAs */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#get-started"
                className="inline-flex items-center justify-center min-h-[44px] px-5 ink-btn-primary font-ui text-[14px] font-medium"
              >
                Run it locally
              </a>
              <a
                href="https://github.com/Qambar-dev-0207/Apex"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center min-h-[44px] px-5 ink-btn font-ui text-[14px] font-medium"
              >
                Read the source
              </a>
            </div>

            {/* Integrated Carbon Ink Runtime CLI Block (with preserved frozen HeroSwarmGate) */}
            <div className="panel-ink relative bg-[#111111] text-[#F4F1EA] rounded-[8px] border-[1.5px] border-[#111111] p-4 overflow-hidden">
              <div className="absolute inset-0 pointer-events-none opacity-80" aria-hidden="true">
                <HeroSwarmGate />
              </div>

              <div className="relative z-10 flex items-center justify-between gap-2 mb-2">
                <span className="font-mono-label text-[11px] uppercase text-[#D2D6DC]">
                  Install from source
                </span>
                <HeroCopyButton command={INSTALL_COMMAND} />
              </div>
              <pre className="relative z-10 font-terminal text-[12px] leading-[1.55] text-[#F4F1EA] whitespace-pre-wrap break-words">
                <code>{INSTALL_COMMAND}</code>
              </pre>
            </div>
          </div>

          {/* Right 7: Clean Interactive Live Run Tape Specimen */}
          <div className="col-span-4 md:col-span-8 lg:col-span-7">
            <LiveRunTape />
          </div>
        </div>
      </div>
    </section>
  );
}
