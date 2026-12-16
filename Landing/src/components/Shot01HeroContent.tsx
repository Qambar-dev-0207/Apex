import { ExternalLink } from "lucide-react";
import { INSTALL_COMMAND, REPO_URL } from "../lib/shots";
import HeroCopyButton from "./HeroCopyButton";
import HeroRunButton from "./HeroRunButton";

/**
 * Pure React Server Component for Shot 01 above-the-fold HTML LCP content.
 * Keeps <h1>, supporting line, CTAs, and install block server-rendered cleanly at 0ms JS.
 */
export default function Shot01HeroContent() {
  return (
    <div
      data-card
      data-card-shot="0"
      className="w-full max-w-[540px] paper-veil p-4 sm:p-6 space-y-2.5 sm:space-y-3.5"
    >
      <p
        data-category-line="true"
        className="font-mono-label text-[11px] sm:text-[12px] font-semibold tracking-[0.03em] text-[#14110F]"
      >
        <span className="border-b-2 border-[#1E3FD8] pb-[2px]">
          A local-first harness for AI agents.
        </span>
      </p>

      <h1 className="font-display text-[clamp(30px,4.2vw,60px)] leading-[0.98] text-[#111111] min-h-[60px]">
        Checks its work.
        <br />
        <span className="italic text-[#B91C2E]">Undoes</span> its mistakes.
      </h1>

      <p className="font-prose text-[13.5px] sm:text-[14.5px] text-[#33373E] min-h-[40px]">
        <span className="border-b-2 border-[#1E3FD8] pb-[1px]">APEX is a harness for AI agents.</span>{" "}
        It plans a task as a graph, <span className="hl-amber">snapshots</span> before edits, and{" "}
        <span className="hl-green">restores clean files</span> on failure.
      </p>

      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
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
        className="bg-[#111111] text-[#F4F1EA] rounded-[4px] p-3 border border-[#111111]"
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="font-mono-label text-[10px] uppercase text-[#D2D6DC]">
            Install from source
          </span>
          <HeroCopyButton command={INSTALL_COMMAND} />
        </div>
        <pre className="font-terminal text-[11px] sm:text-[11.5px] leading-[1.45] text-[#F4F1EA] whitespace-pre-wrap break-all">
          <code>{INSTALL_COMMAND}</code>
        </pre>
      </div>
    </div>
  );
}
