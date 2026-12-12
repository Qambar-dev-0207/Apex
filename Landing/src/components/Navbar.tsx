"use client";

import { useState, useEffect } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";

const NAV_LINKS = [
  { label: "Architecture", href: "#architecture" },
  { label: "Orchestration", href: "#orchestration" },
  { label: "Routing", href: "#models" },
  { label: "Recovery", href: "#evolution" },
  { label: "Benchmarks", href: "#evals" },
  { label: "Quickstart", href: "#quickstart" },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);

  const handleNavClick = (href: string, e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!href.startsWith("#")) return;
    e.preventDefault();
    setMobileOpen(false);
    const id = href.slice(1);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-[#0A0B0D]/92 backdrop-blur-md border-b border-[rgba(238,240,245,0.09)]">
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)] px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
        {/* Left: Flat geometric mark + Wordmark */}
        <a
          href="#hero"
          onClick={(e) => handleNavClick("#hero", e)}
          className="flex items-center gap-3 text-[#EEF0F5] rounded focus-visible:outline-[#FF6E40] shrink-0"
          aria-label="APEX Agent Framework — Back to top"
        >
          <span className="w-7 h-7 rounded-md bg-[#171A20] border border-[rgba(238,240,245,0.14)] flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="w-4 h-4 text-[#FF5A26]"
              aria-hidden="true"
            >
              <path
                d="M5 19L12 5L19 19"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M8.5 13.5H15.5"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="font-sans font-semibold text-[16px] tracking-[-0.01em] text-[#EEF0F5]">
            APEX
          </span>
          <span className="hidden xl:inline-block h-3.5 w-px bg-[rgba(238,240,245,0.14)]" aria-hidden="true" />
          <span className="hidden xl:inline-block text-[13px] text-[#848D9C]">
            Python agent framework
          </span>
        </a>

        {/* Center/Right: Desktop Links */}
        <div className="flex items-center gap-6">
          <nav className="hidden lg:flex items-center gap-5 xl:gap-6" aria-label="Primary">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(link.href, e)}
                className="text-[14px] font-normal text-[#A8B0BE] hover:text-[#EEF0F5] transition-colors duration-150 py-1 whitespace-nowrap"
              >
                {link.label}
              </a>
            ))}
          </nav>

          {/* Single Quiet Primary Nav Action */}
          <a
            href="https://github.com/Qambar-dev-0207/Apex"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#171A20] hover:bg-[#1E222A] border border-[rgba(238,240,245,0.14)] text-[#EEF0F5] text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0"
          >
            <span>View source</span>
            <ArrowUpRight size={14} strokeWidth={1.5} className="text-[#848D9C]" aria-hidden="true" />
          </a>

          {/* Mobile/Tablet Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#101216] border border-[rgba(238,240,245,0.12)] text-[#EEF0F5] hover:bg-[#171A20] transition-colors duration-150 cursor-pointer"
            aria-expanded={mobileOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          >
            {mobileOpen ? <X size={18} strokeWidth={1.5} /> : <Menu size={18} strokeWidth={1.5} />}
          </button>
        </div>
      </div>

      {/* Mobile/Tablet Drawer */}
      {mobileOpen && (
        <div
          id="mobile-navigation"
          className="lg:hidden bg-[#0A0B0D] border-b border-[rgba(238,240,245,0.09)]"
        >
          <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)] px-4 py-4 flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => handleNavClick(item.href, e)}
                className="flex items-center justify-between px-3 py-2.5 rounded-lg text-[14px] text-[#A8B0BE] hover:text-[#EEF0F5] hover:bg-[#101216] transition-colors duration-150"
              >
                <span>{item.label}</span>
              </a>
            ))}
            <div className="pt-3 mt-2 border-t border-[rgba(238,240,245,0.09)]">
              <a
                href="https://github.com/Qambar-dev-0207/Apex"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 w-full h-10 rounded-lg bg-[#EEF0F5] text-[#0A0B0D] text-[14px] font-medium"
              >
                <span>View source on GitHub</span>
                <ArrowUpRight size={15} strokeWidth={1.5} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
