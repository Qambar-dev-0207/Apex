"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export default function HeroCopyButton({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-[6px] border border-[rgba(244,241,234,0.3)] text-[#F4F1EA] hover:bg-[#F4F1EA] hover:text-[#111111] font-mono-label text-[11px] cursor-pointer transition-colors"
      aria-label="Copy install command"
    >
      {copied ? (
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
  );
}
