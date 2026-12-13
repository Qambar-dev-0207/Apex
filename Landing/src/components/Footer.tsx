import { Doodle } from "./DoodleSprite";

export default function Footer() {
  return (
    <footer
      className="panel-paper w-full bg-[#F4F1EA] text-[#111111] border-t-[1.5px] border-[#111111]"
      aria-label="Footer"
    >
      <div className="studio-container py-8">
        <div className="grid grid-cols-4 md:grid-cols-8 lg:grid-cols-12 gap-x-6 gap-y-4 items-center">
          <div className="col-span-4 md:col-span-4 lg:col-span-5 flex flex-wrap items-center gap-4">
            <a
              href="https://github.com/Qambar-dev-0207/Apex"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-[44px] font-ui font-medium text-[14.5px] text-[#111111] underline underline-offset-4 decoration-[rgba(17,17,17,0.35)] hover:text-[#B91C2E]"
            >
              github.com/Qambar-dev-0207/Apex
            </a>

            <div className="flex items-center gap-2 text-[#525760]" aria-hidden="true">
              <Doodle id="doodle-smiley" className="w-5 h-5" />
              <Doodle id="doodle-heart" className="w-4 h-4 text-[#B91C2E]" />
              <Doodle id="doodle-star-5" className="w-4 h-4" />
            </div>
          </div>

          <div className="col-span-4 md:col-span-4 lg:col-span-7 flex flex-wrap items-center md:justify-end gap-x-6 gap-y-2">
            <span className="font-note text-[22px] text-[#111111]">
              Mohammed Qambar Syed
            </span>
            <span className="font-mono-label text-[11px] font-medium px-2.5 py-0.5 border border-[rgba(17,17,17,0.3)] rounded-[4px] bg-[#EAE5DA] text-[#111111]">
              Python 3.10+ · MIT License
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
