"use client";

import { scrollToShot } from "../lib/scrollStore";

export default function HeroRunButton() {
  return (
    <button
      type="button"
      onClick={() => scrollToShot(7)}
      className="group inline-flex items-center gap-2 min-h-[44px] px-5 ink-btn-primary font-mono-label text-[12px] cursor-pointer"
    >
      <span>Run it locally</span>
      <span
        aria-hidden="true"
        className="w-1.5 h-1.5 rounded-full bg-[#B91C2E] transition-transform group-hover:scale-125"
      />
    </button>
  );
}
