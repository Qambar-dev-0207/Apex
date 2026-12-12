"use client";

import { ArrowUpRight } from "lucide-react";

const FOOTER_LINKS = [
  { label: "Architecture", href: "#architecture" },
  { label: "Orchestration", href: "#orchestration" },
  { label: "Topology", href: "#topology" },
  { label: "Recovery", href: "#evolution" },
  { label: "Benchmarks", href: "#evals" },
  { label: "Quickstart", href: "#quickstart" },
];

export default function Footer() {
  const scrollTo = (href: string, e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!href.startsWith("#")) return;
    e.preventDefault();
    document.getElementById(href.slice(1))?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <footer className="w-full bg-[#0A0B0D] border-t border-[rgba(238,240,245,0.09)] text-[#A8B0BE]" aria-label="Footer">
      <div className="max-w-[1360px] mx-auto border-x border-[rgba(238,240,245,0.09)] px-4 sm:px-6 lg:px-8 py-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <a
            href="#hero"
            onClick={(e) => scrollTo("#hero", e)}
            className="text-[15px] font-semibold text-[#EEF0F5] hover:text-white transition-colors duration-150"
          >
            APEX
          </a>
          <span className="text-[#848D9C]">·</span>
          <span className="text-[13px] text-[#848D9C]">
            Local-first Python agent framework by{" "}
            <a
              href="https://github.com/Qambar-dev-0207"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#A8B0BE] hover:text-[#EEF0F5] underline underline-offset-4 decoration-[rgba(238,240,245,0.2)]"
            >
              Qambar
            </a>
          </span>
          <span className="text-[#848D9C]">·</span>
          <span className="font-code text-[12px] text-[#848D9C]">MIT License</span>
        </div>

        <nav aria-label="Footer navigation">
          <ul className="flex flex-wrap items-center gap-5 sm:gap-6 text-[13px]">
            {FOOTER_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={(e) => scrollTo(link.href, e)}
                  className="text-[#A8B0BE] hover:text-[#EEF0F5] transition-colors duration-150"
                >
                  {link.label}
                </a>
              </li>
            ))}
            <li>
              <a
                href="https://github.com/Qambar-dev-0207/Apex/blob/main/docs/EVALUATIONS.md"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#A8B0BE] hover:text-[#EEF0F5] transition-colors duration-150"
              >
                <span>EVALUATIONS.md</span>
                <ArrowUpRight size={13} strokeWidth={1.5} className="text-[#848D9C]" aria-hidden="true" />
              </a>
            </li>
            <li>
              <a
                href="https://github.com/Qambar-dev-0207/Apex"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#EEF0F5] hover:text-[#FF6E40] transition-colors duration-150 font-medium"
              >
                <span>GitHub</span>
                <ArrowUpRight size={13} strokeWidth={1.5} aria-hidden="true" />
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
