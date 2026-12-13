"use client";

import { useState, useEffect } from "react";
import { Menu, X } from "lucide-react";
import ApexFace from "./ApexFace";
import { Doodle } from "./DoodleSprite";

const NAV_ITEMS = [
  { label: "How it works", href: "#how-it-works" },
  { label: "Models & data", href: "#models" },
  { label: "Recovery", href: "#recovery" },
  { label: "Evidence", href: "#evidence" },
  { label: "Get started", href: "#get-started" },
];

const SECTION_IDS = ["hero", "how-it-works", "models", "recovery", "evidence", "get-started"];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [activeHref, setActiveHref] = useState("#how-it-works");
  const [progress, setProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 40);
      if (y === 0) {
        setProgress(0);
        return;
      }
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, Math.max(0, y / max)) : 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    const els = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (el): el is HTMLElement => el !== null
    );
    if (els.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            if (id !== "hero") {
              setActiveHref(`#${id}`);
            }
          }
        }
      },
      { rootMargin: "-35% 0px -50% 0px" }
    );

    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const handleAnchor = (href: string, e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!href.startsWith("#")) return;
    e.preventDefault();
    setOpen(false);
    setActiveHref(href);
    document.getElementById(href.slice(1))?.scrollIntoView();
  };

  return (
    <header className="panel-paper sticky top-0 z-50 w-full bg-[#F4F1EA] border-b border-[rgba(17,17,17,0.18)]">
      <div className="studio-container">
        <div
          className={`grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-6 items-center transition-[min-height] duration-100 ${
            scrolled ? "min-h-[56px]" : "min-h-[64px]"
          }`}
        >
          {/* Cols 1-3: Crisp APEX Wordmark */}
          <div className="col-span-2 md:col-span-3 lg:col-span-3 flex items-center">
            <a
              href="#hero"
              onClick={(e) => handleAnchor("#hero", e)}
              className="group inline-flex items-center gap-2.5 min-h-[44px] px-1 text-[#111111]"
            >
              <span className="inline-flex items-center justify-center p-0.5 border border-[#111111] rounded-[5px] bg-[#F4F1EA]">
                <ApexFace expression="idle" decorative className="w-6 h-6" />
              </span>
              <span className="font-display font-semibold text-[21px] tracking-[-0.02em] text-[#111111]">
                APEX
              </span>
            </a>
          </div>

          {/* Cols 5-10: Clean Nav with Active Red-Pen Circle */}
          <nav
            className="hidden lg:flex lg:col-start-5 lg:col-span-6 items-center justify-between gap-2"
            aria-label="Primary"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeHref === item.href;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={(e) => handleAnchor(item.href, e)}
                  className="group relative inline-flex items-center justify-center min-h-[44px] px-3 text-[14px] font-ui font-medium text-[#111111] whitespace-nowrap"
                >
                  {isActive && (
                    <Doodle
                      id="doodle-circle"
                      className="ink-draw-on absolute inset-0 w-full h-full text-[#B91C2E] scale-105"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                  <span
                    aria-hidden="true"
                    className="absolute bottom-2 left-3 right-3 h-[1.5px] bg-[#111111] scale-x-0 group-hover:scale-x-100 transition-transform duration-100 origin-left"
                  />
                </a>
              );
            })}
          </nav>

          {/* Cols 11-12: GitHub + Mobile Toggle */}
          <div className="col-span-2 md:col-span-5 lg:col-span-2 flex items-center justify-end gap-2">
            <a
              href="https://github.com/Qambar-dev-0207/Apex"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center justify-center min-h-[44px] px-4 ink-btn font-ui text-[13.5px] font-medium whitespace-nowrap"
            >
              GitHub
            </a>

            <button
              type="button"
              onClick={() => setOpen(!open)}
              className="lg:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] ink-btn cursor-pointer"
              aria-expanded={open}
              aria-controls="mobile-nav"
              aria-label={open ? "Close navigation menu" : "Open navigation menu"}
            >
              {open ? <X size={20} strokeWidth={2} /> : <Menu size={20} strokeWidth={2} />}
            </button>
          </div>
        </div>
      </div>

      {/* Scroll-progress pen line along bottom border */}
      <div
        aria-hidden="true"
        className="absolute bottom-0 left-0 right-0 h-[2px] pointer-events-none origin-left bg-[#B91C2E]"
        style={{ transform: `scaleX(${progress})` }}
      />

      {open && (
        <nav
          id="mobile-nav"
          aria-label="Mobile navigation"
          className="lg:hidden bg-[#F4F1EA] border-t border-[rgba(17,17,17,0.18)]"
        >
          <div className="studio-container py-4 flex flex-col gap-1.5">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => handleAnchor(item.href, e)}
                className="flex items-center justify-between min-h-[44px] px-3 rounded-[6px] border border-[rgba(17,17,17,0.18)] text-[14px] font-ui font-medium text-[#111111] hover:bg-[#111111] hover:text-[#F4F1EA]"
              >
                <span>{item.label}</span>
                {activeHref === item.href && (
                  <span className="text-[#B91C2E] font-mono-label text-[11px] font-semibold">
                    Active
                  </span>
                )}
              </a>
            ))}
            <a
              href="https://github.com/Qambar-dev-0207/Apex"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center justify-center min-h-[44px] px-4 ink-btn-primary text-[14px] font-ui font-medium"
            >
              GitHub
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
