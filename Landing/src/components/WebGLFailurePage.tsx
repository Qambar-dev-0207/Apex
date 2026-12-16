"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import {
  CONTACT_CREDIT,
  CONTACT_STAMP,
  getContactRows,
} from "../lib/contact";
import { EVIDENCE_ITEMS } from "../lib/evidence";
import { REWIND_HEADLINE, REWIND_SCOPE_LINE } from "../lib/rewind";
import { INSTALL_COMMAND, REPO_URL, SHOTS } from "../lib/shots";

const emptySubscribe = () => () => {};

/**
 * Safety-net fallback rendered ONLY when WebGL is unavailable, throws, or webglcontextlost cannot recover.
 * Reads directly from single-source data modules (shots.ts, evidence.ts, rewind.ts, contact.ts).
 */
export default function WebGLFailurePage() {
  const [copied, setCopied] = useState(false);
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const contactRows = useMemo(() => getContactRows(isClient), [isClient]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_COMMAND);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      data-failure-page="true"
      className="min-h-[100svh] w-full bg-graph-paper text-[#111111] px-6 py-8 md:px-12 md:py-12"
      style={{
        paddingTop: "max(28px, env(safe-area-inset-top))",
        paddingBottom: "max(36px, env(safe-area-inset-bottom))",
      }}
    >
      <div className="max-w-[760px] mx-auto space-y-8">
        <header className="flex items-center justify-between gap-4 border-b border-[rgba(17,17,17,0.18)] pb-4">
          <div className="flex items-center gap-2">
            <span className="font-display text-[28px] leading-none">APEX</span>
            <span className="inline-flex items-center gap-1.5 font-mono-label text-[13px] font-medium uppercase text-[#33373E]">
              <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#1E3FD8]" />
              agent harness
            </span>
          </div>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 ink-btn font-mono-label text-[13px]"
          >
            <span>Read source</span>
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </header>

        <section className="paper-veil p-6 md:p-8 space-y-5">
          <p className="inline-block font-mono-label text-[13px] font-medium text-[#1E3FD8] border-b-2 border-[#1E3FD8] pb-0.5">
            {SHOTS[0].kicker}
          </p>
          <h1 className="font-display text-[clamp(34px,7vw,52px)] leading-[1.02] text-[#111111]">
            Checks its work.{" "}
            <em className="italic text-[#B91C2E]">Undoes</em> its mistakes.
          </h1>
          <p className="font-mono-label text-[15px] leading-[1.6] text-[#23252A]">
            {SHOTS[0].subline}
          </p>

          <div className="bg-[#111111] text-[#F4F1EA] rounded-[6px] p-4 space-y-2 border border-[#111111]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-label text-[12px] uppercase text-[#D2D6DC]">
                Install from source
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-[4px] border border-[rgba(244,241,234,0.35)] font-mono-label text-[12px] text-[#F4F1EA] hover:bg-[#F4F1EA] hover:text-[#111111] cursor-pointer"
              >
                {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <pre className="font-terminal text-[13px] leading-[1.55] whitespace-pre-wrap break-words m-0">
              <code>{INSTALL_COMMAND}</code>
            </pre>
          </div>
        </section>

        <section className="paper-veil p-6 space-y-3">
          <p className="font-mono-label text-[13px] font-medium uppercase text-[#8A5A00]">
            Verification &amp; System Rollback
          </p>
          <h2 className="font-display text-[28px] leading-tight">{REWIND_HEADLINE}</h2>
          <p className="font-mono-label text-[14px] leading-[1.6] text-[#23252A]">
            {REWIND_SCOPE_LINE}
          </p>
        </section>

        <section className="paper-veil p-6 space-y-3">
          <h2 className="font-display text-[28px] leading-tight">
            Measured Evidence (docs/EVALUATIONS.md)
          </h2>
          <ul className="divide-y divide-[rgba(17,17,17,0.12)]">
            {EVIDENCE_ITEMS.map((item) => (
              <li key={item.id} className="py-3 space-y-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-mono-label text-[14px] font-semibold text-[#111111]">
                    {item.label}
                  </span>
                  <span className="font-mono-label text-[14px] font-semibold text-[#13663F] tabular-slashed">
                    {item.figure}
                  </span>
                </div>
                <p className="font-mono-label text-[13px] leading-[1.5] text-[#33373E]">
                  {item.detail}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <footer className="paper-veil p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono-label text-[12px] uppercase text-[#33373E]">
            <span>{CONTACT_CREDIT}</span>
            <span>{CONTACT_STAMP}</span>
          </div>
          <ul className="space-y-1.5 font-mono-label text-[14px]">
            {contactRows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2">
                <span className="w-20 text-[#525760] text-[12px]">{row.label}</span>
                <a
                  href={row.href}
                  target={row.external ? "_blank" : undefined}
                  rel={row.external ? "noreferrer" : undefined}
                  className="underline underline-offset-4 decoration-[#1E3FD8] hover:text-[#1E3FD8]"
                >
                  {row.displayValue}
                </a>
              </li>
            ))}
          </ul>
        </footer>
      </div>
    </div>
  );
}
