"use client";

interface StaticShotArtworkProps {
  shotIndex: number;
}

/**
 * Lightweight pre-rendered SVG storyboard panels rendered strictly when the 3D WebGL
 * canvas is bypassed (mobile < 768px, prefers-reduced-motion, saveData, no WebGL, or Reduce effects).
 */
export default function StaticShotArtwork({ shotIndex }: StaticShotArtworkProps) {
  return (
    <div
      aria-hidden="true"
      className="w-full border border-[rgba(17,17,17,0.22)] bg-[#EAE5DA] rounded-[2px] p-1.5 md:p-3"
    >
      <svg
        viewBox="0 0 420 150"
        className="w-auto max-w-full max-h-[72px] md:w-full md:max-h-none mx-auto h-auto block"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Desk Grid Hints */}
        <line x1="0" y1="38" x2="420" y2="38" stroke="#D2D6DC" strokeWidth="1" />
        <line x1="0" y1="76" x2="420" y2="76" stroke="#D2D6DC" strokeWidth="1" />
        <line x1="0" y1="114" x2="420" y2="114" stroke="#D2D6DC" strokeWidth="1" />

        {shotIndex === 0 && (
          <>
            <rect x="70" y="26" width="280" height="98" fill="#F4F1EA" stroke="#111111" strokeWidth="1.5" />
            <rect x="86" y="40" width="248" height="70" stroke="#111111" strokeWidth="1" strokeDasharray="180 60" />
            <path d="M290 20 L256 76 L248 80 L252 72 L286 16 Z" fill="#111111" />
            <circle cx="250" cy="78" r="2.5" fill="#B91C2E" />
          </>
        )}

        {shotIndex === 1 && (
          <>
            <rect x="52" y="24" width="316" height="102" fill="#F4F1EA" stroke="#525760" strokeWidth="1.2" strokeDasharray="4 4" />
            <line x1="88" y1="75" x2="332" y2="75" stroke="#525760" strokeWidth="1.2" />
            {[88, 149, 210, 271, 332].map((cx, idx) => (
              <g key={cx}>
                <rect x={cx - 18} y="57" width="36" height="36" fill="#EAE5DA" stroke="#525760" strokeWidth="1.4" strokeDasharray="4 3" />
                <text x={cx} y="79" textAnchor="middle" fill="#111111" fontSize="10" fontFamily="monospace">
                  N{idx + 1}
                </text>
              </g>
            ))}
          </>
        )}

        {shotIndex === 2 && (
          <>
            <rect x="54" y="48" width="150" height="72" fill="#EAE5DA" stroke="#525760" strokeWidth="1.2" />
            <rect x="64" y="40" width="150" height="72" fill="#F4F1EA" stroke="#111111" strokeWidth="1.2" />
            <rect x="190" y="24" width="170" height="78" fill="#F4F1EA" stroke="#111111" strokeWidth="1.5" />
            <path d="M265 44 C220 20, 170 24, 130 48" stroke="#111111" strokeWidth="1.4" strokeDasharray="4 3" />
            <path d="M137 40 L129 48 L140 50" stroke="#111111" strokeWidth="1.4" />
            <text x="275" y="67" textAnchor="middle" fill="#111111" fontSize="10" fontFamily="monospace">
              SNAP 01..04
            </text>
          </>
        )}

        {shotIndex === 3 && (
          <>
            <rect x="44" y="88" width="332" height="38" fill="#F4F1EA" stroke="#111111" strokeWidth="1.2" />
            <rect x="74" y="76" width="44" height="24" fill="#111111" />
            <text x="96" y="92" textAnchor="middle" fill="#F4F1EA" fontSize="9" fontFamily="monospace">
              LOCAL
            </text>
            <line x1="168" y1="54" x2="168" y2="96" stroke="#525760" strokeWidth="1.2" />
            <rect x="146" y="28" width="44" height="24" fill="#111111" />
            <text x="168" y="44" textAnchor="middle" fill="#F4F1EA" fontSize="9" fontFamily="monospace">
              CLOUD
            </text>
            <line x1="244" y1="54" x2="244" y2="96" stroke="#525760" strokeWidth="1.2" />
            <rect x="222" y="28" width="44" height="24" fill="#111111" />
            <text x="244" y="44" textAnchor="middle" fill="#F4F1EA" fontSize="9" fontFamily="monospace">
              CLOUD
            </text>
            <rect x="298" y="76" width="44" height="24" fill="#EAE5DA" stroke="#111111" strokeWidth="1.3" />
            <text x="320" y="92" textAnchor="middle" fill="#111111" fontSize="9" fontFamily="monospace">
              AST
            </text>
          </>
        )}

        {shotIndex === 4 && (
          <>
            <rect x="0" y="0" width="420" height="16" fill="#111111" />
            <rect x="0" y="134" width="420" height="16" fill="#111111" />
            <rect x="64" y="28" width="292" height="94" fill="#F4F1EA" stroke="#111111" strokeWidth="1.4" />
            <path
              d="M245 45 C278 38, 315 56, 312 78 C310 100, 275 112, 240 105 C215 99, 206 72, 245 45 Z"
              fill="#B91C2E"
              fillOpacity="0.86"
            />
            <rect x="244" y="60" width="32" height="32" fill="#B91C2E" stroke="#111111" strokeWidth="1.5" />
            <line x1="252" y1="68" x2="268" y2="84" stroke="#F4F1EA" strokeWidth="2" />
            <line x1="268" y1="68" x2="252" y2="84" stroke="#F4F1EA" strokeWidth="2" />
          </>
        )}

        {shotIndex === 5 && (
          <>
            <rect x="76" y="42" width="180" height="72" fill="#F4F1EA" stroke="#111111" strokeWidth="1.5" />
            <text x="166" y="81" textAnchor="middle" fill="#111111" fontSize="10" fontFamily="monospace">
              SNAP 03 RESTORED
            </text>
            <g transform="translate(260, 48) rotate(14)">
              <rect x="0" y="0" width="110" height="58" fill="#F4F1EA" stroke="#B91C2E" strokeWidth="1.3" />
              <circle cx="54" cy="28" r="18" fill="#B91C2E" fillOpacity="0.75" />
              <text x="55" y="50" textAnchor="middle" fill="#B91C2E" fontSize="8" fontFamily="monospace">
                TORN OUT
              </text>
            </g>
          </>
        )}

        {shotIndex === 6 && (
          <>
            {[-20, -10, 0, 10, 20].map((deg, idx) => (
              <g key={deg} transform={`translate(${148 + idx * 30}, 76) rotate(${deg})`}>
                <rect x="-26" y="-44" width="52" height="86" fill="#F4F1EA" stroke="#111111" strokeWidth="1.2" />
                <line x1="-16" y1="-26" x2="16" y2="-26" stroke="#111111" strokeWidth="1.2" />
                <line x1="-16" y1="-16" x2="12" y2="-16" stroke="#525760" strokeWidth="1" />
              </g>
            ))}
          </>
        )}

        {shotIndex === 7 && (
          <>
            <rect x="82" y="34" width="256" height="84" fill="#F4F1EA" stroke="#111111" strokeWidth="1.5" />
            <rect x="128" y="48" width="164" height="54" fill="#111111" />
            <text x="210" y="79" textAnchor="middle" fill="#F4F1EA" fontSize="10" fontFamily="monospace">
              $ python main.py --tui
            </text>
          </>
        )}
      </svg>
    </div>
  );
}
