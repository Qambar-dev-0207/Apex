import { ExternalLink } from "lucide-react";
import { INSTALL_COMMAND, REPO_URL } from "../lib/shots";
import HeroCopyButton from "./HeroCopyButton";
import HeroRunButton from "./HeroRunButton";

/**
 * Pure React Server Component for Shot 01 HTML LCP content (and Failure Page / portrait bottom card mirror).
 * Keeps <h1>, category line, CTAs, and install block server-rendered cleanly at 0ms JS.
 */
export default function Shot01HeroContent() {
  return (
    <div
      data-card
      data-card-shot="0"
      className="w-full max-w-[540px] paper-veil p-3 sm:p-6 space-y-1.5 sm:space-y-3.5 max-h-[31svh] sm:max-h-none overflow-y-auto overscroll-contain"
    >
      <p
        data-category-line="true"
        className="font-mono-label text-[14px] sm:text-[12px] font-medium tracking-[0.02em] text-[#14110F]"
      >
        <span className="border-b-2 border-[#1E3FD8] pb-[2px]">
          A local-first harness for AI agents.
        </span>
      </p>

      <h1 className="font-display text-[clamp(28px,8vw,34px)] sm:text-[clamp(30px,4.2vw,60px)] leading-[0.98] text-[#111111]">
        Checks its work.{" "}
        <br className="hidden sm:inline" />
        <span className="italic text-[#B91C2E]">Undoes</span> its mistakes.
      </h1>

      <p className="font-prose text-[16px] sm:text-[14.5px] leading-[1.42] text-[#23252A]">
        <span className="border-b-2 border-[#1E3FD8] pb-[1px]">APEX is a harness for AI agents.</span>{" "}
        Plans tasks as graphs, <span className="hl-amber">snapshots</span> edits, and{" "}
        <span className="hl-green">restores clean files</span> on failure.
      </p>

      <div className="hidden sm:flex flex-wrap items-center gap-2.5 sm:gap-3">
        <HeroRunButton />
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 min-h-[44px] px-4 sm:px-5 ink-btn font-mono-label text-[12px]"
        >
          <span>Read the source</span>
          <ExternalLink size={13} aria-hidden="true" />
        </a>
      </div>

      <div
        id="install-command"
        className="bg-[#111111] text-[#F4F1EA] rounded-[4px] p-2.5 sm:p-3 border border-[#111111]"
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="font-mono-label text-[12px] sm:text-[10px] font-medium uppercase text-[#D2D6DC]">
            Install from source
          </span>
          <HeroCopyButton command={INSTALL_COMMAND} />
        </div>
        <pre className="font-terminal text-[13px] sm:text-[11.5px] leading-[1.4] text-[#F4F1EA] whitespace-pre-wrap break-all m-0">
          <code>{INSTALL_COMMAND}</code>
        </pre>
      </div>
    </div>
  );
}
