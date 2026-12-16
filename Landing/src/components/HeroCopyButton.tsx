"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { shareOrCopyCommand } from "../lib/touchFeatures";

export default function HeroCopyButton({ command }: { command: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "shared">("idle");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setStatus("copied");
      setTimeout(() => setStatus("idle"), 1800);
    } catch {
      setStatus("idle");
    }
  };

  const handleShare = async () => {
    const res = await shareOrCopyCommand(command);
    if (res === "shared" || res === "copied") {
      setStatus(res);
      setTimeout(() => setStatus("idle"), 1800);
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      <button
        type="button"
        onClick={handleShare}
        className="sm:hidden inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-[6px] border border-[rgba(244,241,234,0.3)] text-[#F4F1EA] font-mono-label text-[13px] font-medium cursor-pointer"
        aria-label="Share install command"
      >
        {status === "shared" ? <Check size={14} aria-hidden="true" /> : <Share2 size={14} aria-hidden="true" />}
        <span>{status === "shared" ? "Shared" : "Share"}</span>
      </button>

      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[6px] border border-[rgba(244,241,234,0.3)] text-[#F4F1EA] hover:bg-[#F4F1EA] hover:text-[#111111] font-mono-label text-[13px] sm:text-[11px] font-medium cursor-pointer transition-colors"
        aria-label="Copy install command"
      >
        {status === "copied" ? (
          <>
            <Check size={14} strokeWidth={2} aria-hidden="true" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy size={14} strokeWidth={2} aria-hidden="true" />
            <span>Copy</span>
          </>
        )}
      </button>
    </div>
  );
}
