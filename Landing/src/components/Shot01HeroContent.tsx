import { ExternalLink } from "lucide-react";
import { INSTALL_COMMAND, REPO_URL, SHOTS } from "../lib/shots";
import HeroCopyButton from "./HeroCopyButton";
import HeroRunButton from "./HeroRunButton";

/**
 * Pure React Server Component for Shot 01 above-the-fold HTML LCP content.
 * Keeps <h1>, supporting line, CTAs, and install block server-rendered cleanly at 0ms JS.
 */
export default function Shot01HeroContent() {
  return (
    <div className="max-w-[540px] paper-veil p-5 sm:p-7 space-y-5">
      <h1 className="font-display text-[clamp(42px,5vw,66px)] leading-[0.98] text-[#111111] min-h-[82px]">
        Checks its work.
        <br />
        <span className="italic text-[#B91C2E]">Undoes</span> its mistakes.
      </h1>

      <p className="font-prose text-[13.5px] sm:text-[14.5px] text-[#33373E] min-h-[44px]">
        {SHOTS[0].subline}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <HeroRunButton />
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 min-h-[44px] px-5 ink-btn font-mono-label text-[12px]"
        >
          <span>Read the source</span>
          <ExternalLink size={13} aria-hidden="true" />
        </a>
      </div>

      <div
        id="install-command"
        className="bg-[#111111] text-[#F4F1EA] rounded-[4px] p-3.5 border border-[#111111]"
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="font-mono-label text-[10px] uppercase text-[#D2D6DC]">
            Install from source
          </span>
          <HeroCopyButton command={INSTALL_COMMAND} />
        </div>
        <pre className="font-terminal text-[11.5px] leading-[1.5] text-[#F4F1EA] whitespace-pre-wrap break-words">
          <code>{INSTALL_COMMAND}</code>
        </pre>
      </div>
    </div>
  );
}
