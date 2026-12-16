"use client";

import {
  DRAWER_DATA,
  EXTERNAL_SLIP_DATA,
  FILE_TILE_DATA,
  GATE_DATA,
  LANE_STATIONS,
  STEP_BLOCKS,
} from "../lib/dioramaWorld";

interface StaticShotArtworkProps {
  shotIndex: number;
}

const VERB_PIPELINE = ["PLAN", "SNAPSHOT", "RUN", "VERIFY", "RESTORE"] as const;

/**
 * Lightweight pre-rendered SVG storyboard panels rendered when the 3D WebGL
 * canvas is bypassed (mobile < 768px, prefers-reduced-motion, saveData, no WebGL, or Reduce effects).
 * Shots 02-06 mirror the unified paper-craft diorama with repo-grounded labels and the 5 verbs.
 */
export default function StaticShotArtwork({ shotIndex }: StaticShotArtworkProps) {
  return (
    <div
      data-static-diorama="true"
      aria-hidden="true"
      className="w-full border border-[rgba(17,17,17,0.22)] bg-[#EAE5DA] rounded-[2px] p-2 md:p-3 space-y-2"
    >
      <svg
        viewBox="0 0 420 180"
        className="w-full max-w-[520px] mx-auto h-auto block"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Desk Grid Hints */}
        <line x1="0" y1="36" x2="420" y2="36" stroke="#D2D6DC" strokeWidth="1" />
        <line x1="0" y1="72" x2="420" y2="72" stroke="#D2D6DC" strokeWidth="1" />
        <line x1="0" y1="108" x2="420" y2="108" stroke="#D2D6DC" strokeWidth="1" />
        <line x1="0" y1="144" x2="420" y2="144" stroke="#D2D6DC" strokeWidth="1" />

        {shotIndex === 0 && (
          <>
            <rect x="64" y="28" width="292" height="122" fill="#F4F1EA" stroke="#111111" strokeWidth="1.5" />
            <rect x="80" y="42" width="260" height="94" stroke="#111111" strokeWidth="1" strokeDasharray="180 60" />
            <path d="M298 22 L262 84 L254 88 L258 80 L294 18 Z" fill="#111111" />
            <circle cx="256" cy="86" r="3" fill="#B91C2E" />
          </>
        )}

        {/* SHOT 02: PLAN (Tracing sheet floating above pristine src/calc.py + 5 dashed blocks) */}
        {shotIndex === 1 && (
          <>
            {/* Tracing paper sheet (PLAN layer) */}
            <rect x="18" y="14" width="384" height="96" fill="#FAF7EE" stroke="#525760" strokeWidth="1.2" strokeDasharray="4 4" />
            <line x1="56" y1="54" x2="364" y2="54" stroke="#525760" strokeWidth="1.2" />
            {STEP_BLOCKS.map((b, idx) => {
              const cx = 56 + idx * 77;
              return (
                <g key={b.id}>
                  <rect x={cx - 32} y="34" width="64" height="38" fill="#EAE5DA" stroke="#525760" strokeWidth="1.3" strokeDasharray="4 2" />
                  <circle cx={cx + 23} cy="42" r="3" fill="#111111" />
                  <text x={cx} y="57" textAnchor="middle" fill="#111111" fontSize="7.5" fontFamily="monospace" fontWeight="700">
                    {b.label}
                  </text>
                </g>
              );
            })}
            <rect x="150" y="84" width="120" height="18" fill="#F4F1EA" stroke="#111111" strokeWidth="1.1" />
            <text x="210" y="96" textAnchor="middle" fill="#111111" fontSize="8" fontFamily="monospace" fontWeight="700">
              disk untouched
            </text>
            {/* Pristine DISK src/calc.py below */}
            <rect x="130" y="122" width="160" height="44" fill="#F4F1EA" stroke="#111111" strokeWidth="1.3" />
            <text x="140" y="136" fill="#111111" fontSize="8" fontFamily="monospace" fontWeight="700">
              {FILE_TILE_DATA.filename}
            </text>
            <text x="140" y="152" fill="#525760" fontSize="7.5" fontFamily="monospace">
              {FILE_TILE_DATA.lines[0]}
            </text>
          </>
        )}

        {/* SHOT 03: SNAPSHOT (tags -> backups/harness_ts/ + file copy) */}
        {shotIndex === 2 && (
          <>
            {/* Harness Lane sign (cobalt APEX) */}
            <rect x="166" y="16" width="88" height="20" fill="#DCE0EE" stroke="#1E3FD8" strokeWidth="1.4" />
            <text x="210" y="29" textAnchor="middle" fill="#1E3FD8" fontSize="8.5" fontFamily="monospace" fontWeight="700">
              {LANE_STATIONS[0]}
            </text>
            {/* Backups Drawer (cobalt frame + amber CKPT tab highlight) */}
            <rect x="28" y="64" width="162" height="92" fill="#DCE0EE" stroke="#1E3FD8" strokeWidth="1.5" />
            <text x="109" y="146" textAnchor="middle" fill="#1E3FD8" fontSize="8.5" fontFamily="monospace" fontWeight="700">
              {DRAWER_DATA.label}
            </text>
            {DRAWER_DATA.tabs.map((tab, i) => (
              <g key={tab}>
                <rect x={190} y={70 + i * 18} width="26" height="14" fill={i === 2 ? "#FFC94A" : "#F4F1EA"} stroke={i === 2 ? "#8A5A00" : "#1E3FD8"} strokeWidth="1.1" />
                <text x={203} y={80 + i * 18} textAnchor="middle" fill={i === 2 ? "#14110F" : "#1E3FD8"} fontSize="7.5" fontFamily="monospace" fontWeight="700">
                  {tab}
                </text>
              </g>
            ))}
            {/* Dashed copy arc + amber SNAP tags */}
            <path d="M268 78 C216 32, 162 34, 118 72" stroke="#1E3FD8" strokeWidth="1.5" strokeDasharray="4 3" />
            <path d="M126 64 L117 73 L129 75" stroke="#1E3FD8" strokeWidth="1.5" />
            <rect x="162" y="48" width="66" height="18" fill="#FFC94A" stroke="#8A5A00" strokeWidth="1.2" />
            <text x="195" y="60" textAnchor="middle" fill="#14110F" fontSize="8" fontFamily="monospace" fontWeight="700">
              SNAP 01..03
            </text>
            {/* File Tile */}
            <rect x="242" y="76" width="150" height="78" fill="#F4F1EA" stroke="#111111" strokeWidth="1.4" />
            <text x="252" y="92" fill="#111111" fontSize="8.5" fontFamily="monospace" fontWeight="700">
              {FILE_TILE_DATA.filename}
            </text>
            <text x="252" y="114" fill="#525760" fontSize="8" fontFamily="monospace">
              {FILE_TILE_DATA.lines[0]}
            </text>
            <text x="252" y="132" fill="#525760" fontSize="8" fontFamily="monospace">
              {FILE_TILE_DATA.lines[1]}
            </text>
          </>
        )}

        {/* SHOT 04: RUN (local grounded vs cloud 3-string violet tether + green VERIFY gate pass) */}
        {shotIndex === 3 && (
          <>
            <rect x="18" y="106" width="384" height="58" fill="#DCE0EE" stroke="#1E3FD8" strokeWidth="1.2" />
            {/* 1. Inspect (local, verified green wash) */}
            <rect x="26" y="116" width="76" height="36" fill="#D6E8DC" stroke="#13663F" strokeWidth="1.4" />
            <text x="64" y="134" textAnchor="middle" fill="#14110F" fontSize="7.5" fontFamily="monospace" fontWeight="700">
              1. Inspect
            </text>
            <text x="64" y="146" textAnchor="middle" fill="#13663F" fontSize="7" fontFamily="monospace" fontWeight="700">
              local ✓
            </text>
            {/* 2. Plan DAG (cloud) & 3. Edit file (cloud) — Shot 04 violet */}
            {[
              { x: 118, title: "2. Plan DAG" },
              { x: 206, title: "3. Edit file" },
            ].map((c) => (
              <g key={c.title}>
                <line x1={c.x + 12} y1="30" x2={c.x + 12} y2="62" stroke="#6E4BD8" strokeWidth="1.2" />
                <line x1={c.x + 36} y1="30" x2={c.x + 36} y2="62" stroke="#6E4BD8" strokeWidth="1.2" />
                <line x1={c.x + 60} y1="30" x2={c.x + 60} y2="62" stroke="#6E4BD8" strokeWidth="1.2" />
                <rect x={c.x + 10} y="14" width="52" height="16" fill="#E6E2F0" stroke="#6E4BD8" strokeWidth="1.2" />
                <text x={c.x + 36} y="25" textAnchor="middle" fill="#6E4BD8" fontSize="7.5" fontFamily="monospace" fontWeight="700">
                  cloud
                </text>
                <rect x={c.x} y="60" width="74" height="34" fill="#D6E8DC" stroke="#13663F" strokeWidth="1.4" />
                <text x={c.x + 37} y="80" textAnchor="middle" fill="#14110F" fontSize="7.5" fontFamily="monospace" fontWeight="700">
                  {c.title}
                </text>
              </g>
            ))}
            {/* VERIFY Gate (cobalt arch + green lamp + green tick) */}
            <rect x="304" y="68" width="90" height="84" stroke="#1E3FD8" strokeWidth="1.5" fill="none" />
            <rect x="308" y="54" width="82" height="18" fill="#DCE0EE" stroke="#1E3FD8" strokeWidth="1.2" />
            <text x="345" y="66" textAnchor="middle" fill="#1E3FD8" fontSize="8" fontFamily="monospace" fontWeight="700">
              {GATE_DATA.stationLabel}
            </text>
            <circle cx="381" cy="63" r="4" fill="#1F9D63" stroke="#13663F" strokeWidth="1" />
            <path d="M332 108 L345 121 L370 92" stroke="#1F9D63" strokeWidth="3" strokeLinecap="round" />
          </>
        )}

        {/* SHOT 05: FAILURE (Verify Gate slams REJECTED, src/calc.py line 2 struck, external slip static) */}
        {shotIndex === 4 && (
          <>
            <rect x="0" y="0" width="420" height="12" fill="#111111" />
            <rect x="0" y="168" width="420" height="12" fill="#111111" />
            {/* Failed Block 4 */}
            <rect x="22" y="34" width="112" height="58" fill="#F9E0E3" stroke="#B91C2E" strokeWidth="1.6" />
            <text x="78" y="58" textAnchor="middle" fill="#B91C2E" fontSize="8.5" fontFamily="monospace" fontWeight="700">
              4. Verify
            </text>
            <text x="78" y="74" textAnchor="middle" fill="#B91C2E" fontSize="7.5" fontFamily="monospace">
              VERIFY FAILED
            </text>
            {/* VERIFY Gate slammed REJECTED */}
            <rect x="150" y="28" width="114" height="68" stroke="#B91C2E" strokeWidth="1.6" fill="#FAF7EE" />
            <rect x="164" y="52" width="86" height="22" fill="#FDF0F1" stroke="#B91C2E" strokeWidth="1.5" />
            <text x="207" y="66" textAnchor="middle" fill="#B91C2E" fontSize="9.5" fontFamily="monospace" fontWeight="800">
              {GATE_DATA.stampLabel}
            </text>
            {/* Struck src/calc.py */}
            <rect x="28" y="104" width="236" height="54" fill="#F7ECEE" stroke="#B91C2E" strokeWidth="1.4" />
            <text x="38" y="120" fill="#111111" fontSize="8" fontFamily="monospace" fontWeight="700">
              {FILE_TILE_DATA.filename}: {FILE_TILE_DATA.lines[0]}
            </text>
            <line x1="38" y1="136" x2="178" y2="136" stroke="#B91C2E" strokeWidth="2" />
            <text x="38" y="140" fill="#B91C2E" fontSize="7.5" fontFamily="monospace">
              {FILE_TILE_DATA.lines[1]}
            </text>
            <text x="38" y="152" fill="#B91C2E" fontSize="8" fontFamily="monospace" fontWeight="700">
              {FILE_TILE_DATA.failAnnotation}
            </text>
            {/* Untouched External API Slip */}
            <rect x="278" y="96" width="122" height="58" fill="#EBE5D5" stroke="#525760" strokeWidth="1.2" />
            <text x="339" y="118" textAnchor="middle" fill="#111111" fontSize="7.5" fontFamily="monospace" fontWeight="700">
              {EXTERNAL_SLIP_DATA.title}
            </text>
            <rect x="288" y="126" width="102" height="18" stroke="#111111" strokeWidth="1.1" />
            <text x="339" y="138" textAnchor="middle" fill="#111111" fontSize="7" fontFamily="monospace" fontWeight="700">
              {EXTERNAL_SLIP_DATA.stamp}
            </text>
          </>
        )}

        {/* SHOT 06: REWIND / FINAL ANNOTATED DIORAMA SUMMARY */}
        {shotIndex === 5 && (
          <>
            {/* Backups Drawer (cobalt frame + amber SNAP 03) */}
            <rect x="16" y="42" width="114" height="72" fill="#DCE0EE" stroke="#1E3FD8" strokeWidth="1.4" />
            <text x="73" y="72" textAnchor="middle" fill="#1E3FD8" fontSize="7.5" fontFamily="monospace" fontWeight="700">
              {DRAWER_DATA.label}
            </text>
            <rect x="50" y="84" width="46" height="16" fill="#FFC94A" stroke="#8A5A00" strokeWidth="1" />
            <text x="73" y="95" textAnchor="middle" fill="#14110F" fontSize="7.5" fontFamily="monospace" fontWeight="700">
              SNAP 03
            </text>
            {/* shutil.copy2() Restore Arc (cobalt APEX) */}
            <path d="M132 76 C158 26, 198 26, 224 72" stroke="#1E3FD8" strokeWidth="1.6" strokeDasharray="4 3" />
            <path d="M214 66 L225 74 L224 61" stroke="#1E3FD8" strokeWidth="1.5" />
            <rect x="134" y="20" width="90" height="18" fill="#F4F1EA" stroke="#1E3FD8" strokeWidth="1.2" />
            <text x="179" y="32" textAnchor="middle" fill="#1E3FD8" fontSize="7.5" fontFamily="monospace" fontWeight="700">
              {DRAWER_DATA.copyArcLabel}
            </text>
            {/* Restored File Tile (green RESTORED highlight) */}
            <rect x="148" y="54" width="128" height="62" fill="#D6E8DC" stroke="#13663F" strokeWidth="1.4" />
            <text x="156" y="69" fill="#14110F" fontSize="7.5" fontFamily="monospace" fontWeight="700">
              {FILE_TILE_DATA.filename}
            </text>
            <rect x="218" y="58" width="52" height="14" stroke="#13663F" strokeWidth="1" fill="#7BE0A1" />
            <text x="244" y="68" textAnchor="middle" fill="#14110F" fontSize="6.5" fontFamily="monospace" fontWeight="700">
              RESTORED
            </text>
            <text x="156" y="88" fill="#14110F" fontSize="7" fontFamily="monospace">
              {FILE_TILE_DATA.lines[0]}
            </text>
            <text x="156" y="102" fill="#14110F" fontSize="7" fontFamily="monospace">
              {FILE_TILE_DATA.lines[1]}
            </text>
            {/* External Slip Static */}
            <rect x="288" y="48" width="116" height="66" fill="#EBE5D5" stroke="#525760" strokeWidth="1.2" />
            <text x="346" y="72" textAnchor="middle" fill="#111111" fontSize="7" fontFamily="monospace" fontWeight="700">
              {EXTERNAL_SLIP_DATA.title}
            </text>
            <rect x="296" y="82" width="100" height="16" stroke="#111111" strokeWidth="1" />
            <text x="346" y="93" textAnchor="middle" fill="#111111" fontSize="6.5" fontFamily="monospace" fontWeight="700">
              {EXTERNAL_SLIP_DATA.stamp}
            </text>
            {/* 5-Verb Bottom Legend */}
            {VERB_PIPELINE.map((verb, i) => {
              const vx = 16 + i * 79;
              const isRestore = verb === "RESTORE";
              return (
                <g key={verb}>
                  <rect x={vx} y="132" width="70" height="24" fill={isRestore ? "#7BE0A1" : "#F4F1EA"} stroke={isRestore ? "#13663F" : "#1E3FD8"} strokeWidth="1.3" />
                  <text x={vx + 35} y="147" textAnchor="middle" fill={isRestore ? "#14110F" : "#1E3FD8"} fontSize="7.5" fontFamily="monospace" fontWeight="700">
                    {verb}
                  </text>
                </g>
              );
            })}
          </>
        )}

        {shotIndex === 6 && (
          <>
            {[-20, -10, 0, 10, 20].map((deg, idx) => (
              <g key={deg} transform={`translate(${148 + idx * 30}, 92) rotate(${deg})`}>
                <rect x="-26" y="-44" width="52" height="86" fill="#F4F1EA" stroke="#111111" strokeWidth="1.2" />
                <line x1="-16" y1="-26" x2="16" y2="-26" stroke="#111111" strokeWidth="1.2" />
                <line x1="-16" y1="-16" x2="12" y2="-16" stroke="#525760" strokeWidth="1" />
              </g>
            ))}
          </>
        )}

        {shotIndex === 7 && (
          <>
            <rect x="82" y="44" width="256" height="90" fill="#F4F1EA" stroke="#111111" strokeWidth="1.5" />
            <rect x="128" y="60" width="164" height="58" fill="#111111" />
            <text x="210" y="93" textAnchor="middle" fill="#F4F1EA" fontSize="10" fontFamily="monospace">
              $ python main.py --tui
            </text>
          </>
        )}
      </svg>

      {/* Static Accessible 5-Verb Diorama Mirror Caption for Screen Readers & Static Mode */}
      {shotIndex >= 1 && shotIndex <= 5 && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[rgba(17,17,17,0.14)] pt-1.5 font-mono-label text-[10px] text-[#33373E]">
          <span>{VERB_PIPELINE.join(" -> ")}</span>
          <span>{`${FILE_TILE_DATA.filename} // ${DRAWER_DATA.label}`}</span>
        </div>
      )}
    </div>
  );
}
