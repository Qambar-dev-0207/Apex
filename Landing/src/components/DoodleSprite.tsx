// Reusable SVG filter defs + hand-drawn doodle symbol sprite (server-rendered, zero JS cost)

export function DoodleSprite() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="fixed w-0 h-0 overflow-hidden pointer-events-none"
      width="0"
      height="0"
    >
      <defs>
        {/* Subtle wobbly pen stroke */}
        <filter id="ink-wobble" x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="2" seed="2" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="3" xChannelSelector="R" yChannelSelector="G" />
        </filter>

        {/* Alternating seeds for subtle stop-motion line boil */}
        <filter id="ink-wobble-b" x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="3" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <filter id="ink-wobble-c" x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence type="fractalNoise" baseFrequency="0.019" numOctaves="2" seed="13" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="3" xChannelSelector="R" yChannelSelector="G" />
        </filter>

        {/* Stronger hand-cut / ink-bled roughness for display headers & scribble blocks */}
        <filter id="ink-rough" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="5" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="3.5" xChannelSelector="R" yChannelSelector="G" />
        </filter>

        {/* High-frequency paper tooth grain pattern */}
        <filter id="grain-filter" x="0%" y="0%" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="11" stitchTiles="stitch" />
          <feColorMatrix
            type="matrix"
            values="0 0 0 0 0.08  0 0 0 0 0.08  0 0 0 0 0.07  0 0 0 0.25 0"
          />
        </filter>

        {/* 1. 4-point sparkle star */}
        <symbol id="doodle-star-4" viewBox="0 0 48 48">
          <path
            d="M24 3 C25.5 16, 30 21, 44 24 C30 26.5, 25.5 31, 24 45 C22 31, 18 26.5, 4 24 C17.5 21, 22.5 16, 24 3 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </symbol>

        {/* 2. 5-point irregular star */}
        <symbol id="doodle-star-5" viewBox="0 0 48 48">
          <path
            d="M24 4 L29 17 L43 18 L32 27 L36 42 L24 33 L12 42 L15 27 L5 18 L19 17 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </symbol>

        {/* 3. Straight sketchy arrow */}
        <symbol id="doodle-arrow-straight" viewBox="0 0 72 32">
          <path
            d="M4 17 Q24 14 44 16 T64 15 M52 7 L66 15 L53 25"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </symbol>

        {/* 4. Looping CTA arrow */}
        <symbol id="doodle-arrow-loop" viewBox="0 0 80 56">
          <path
            d="M6 42 C18 46, 34 36, 32 22 C30 12, 18 14, 21 24 C24 34, 48 34, 70 16 M57 12 L72 15 L65 29"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </symbol>

        {/* 5. Ballpoint spiral */}
        <symbol id="doodle-spiral" viewBox="0 0 48 48">
          <path
            d="M24 24 C26 22, 28 24, 26 27 C23 30, 18 28, 18 23 C18 16, 27 14, 32 19 C38 25, 34 36, 24 37 C13 38, 8 27, 11 17 C15 7, 29 4, 38 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </symbol>

        {/* 6. Hand-drawn circle loop (open with overlap) */}
        <symbol id="doodle-circle" viewBox="0 0 120 52">
          <path
            d="M14 28 C12 10, 48 5, 86 9 C112 12, 118 32, 96 42 C68 50, 18 47, 8 33 C5 24, 22 14, 38 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </symbol>

        {/* 7. Concentric scribble circles */}
        <symbol id="doodle-circle-concentric" viewBox="0 0 64 64">
          <path
            d="M32 8 C47 7, 56 19, 55 33 C54 47, 41 56, 27 54 C13 52, 7 39, 10 25 C12 15, 22 10, 35 12 M33 17 C42 18, 46 25, 45 34 C44 42, 36 47, 27 45 C19 43, 17 34, 20 26 C22 21, 27 18, 33 19"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </symbol>

        {/* 8. Sketchy smiley face */}
        <symbol id="doodle-smiley" viewBox="0 0 56 56">
          <path
            d="M28 5 C42 4, 52 15, 51 29 C50 43, 39 51, 25 50 C12 49, 4 38, 6 24 C8 12, 18 6, 29 6 M20 21 L21 25 M35 20 L34 25 M16 33 C22 41, 35 40, 40 32"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </symbol>

        {/* 9. Ink heart */}
        <symbol id="doodle-heart" viewBox="0 0 48 44">
          <path
            d="M24 39 C15 32, 5 24, 5 14 C5 7, 13 4, 19 9 C22 11, 23 13, 24 15 C25 13, 27 10, 31 8 C37 5, 43 9, 43 15 C43 25, 32 32, 24 39 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </symbol>

        {/* 10. Sun with uneven rays */}
        <symbol id="doodle-sun" viewBox="0 0 64 64">
          <path
            d="M32 19 C39 19, 44 24, 44 32 C44 39, 39 45, 31 44 C24 44, 19 38, 20 31 C20 24, 25 19, 33 20 M32 5 L32 13 M32 50 L31 59 M5 32 L14 31 M50 32 L59 33 M13 13 L19 19 M45 45 L52 51 M50 13 L44 19 M19 45 L12 52"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </symbol>

        {/* 11. Chunky asterisk */}
        <symbol id="doodle-asterisk" viewBox="0 0 40 40">
          <path
            d="M20 4 L20 36 M6 12 L34 28 M34 12 L6 28"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </symbol>

        {/* 12. Flower daisy */}
        <symbol id="doodle-flower" viewBox="0 0 56 56">
          <path
            d="M28 22 C31 22, 34 25, 34 28 C34 31, 31 34, 28 34 C25 34, 22 31, 22 28 C22 25, 25 22, 28 22 M28 21 C23 11, 33 10, 29 21 M33 25 C44 19, 46 29, 34 29 M32 33 C40 42, 31 48, 28 35 M24 33 C17 44, 9 37, 22 30 M22 26 C11 21, 14 11, 25 22"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </symbol>

        {/* 13. Double-stroke X */}
        <symbol id="doodle-x" viewBox="0 0 36 36">
          <path
            d="M6 7 L30 29 M31 6 L5 30"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </symbol>

        {/* 14. Horizontal underline squiggle */}
        <symbol id="doodle-squiggle" viewBox="0 0 220 18" preserveAspectRatio="none">
          <path
            d="M2 11 Q16 3 30 10 T58 9 T86 11 T114 8 T142 10 T170 8 T198 11 L218 9"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </symbol>

        {/* 15. Scalloped divider strip */}
        <symbol id="doodle-scallop" viewBox="0 0 240 16" preserveAspectRatio="none">
          <path
            d="M0 12 Q12 2 24 12 Q36 2 48 12 Q60 2 72 12 Q84 2 96 12 Q108 2 120 12 Q132 2 144 12 Q156 2 168 12 Q180 2 192 12 Q204 2 216 12 Q228 2 240 12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </symbol>

        {/* 16. Zig-zag scribble divider */}
        <symbol id="doodle-zigzag" viewBox="0 0 240 18" preserveAspectRatio="none">
          <path
            d="M2 13 L14 4 L27 14 L40 3 L53 14 L67 4 L80 14 L94 4 L107 14 L121 3 L134 14 L148 4 L161 14 L175 4 L189 14 L203 4 L217 14 L231 5 L238 11"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </symbol>

        {/* 17. Checkerboard strip */}
        <symbol id="doodle-checker" viewBox="0 0 120 20">
          <rect x="0" y="0" width="12" height="10" fill="currentColor" />
          <rect x="12" y="10" width="12" height="10" fill="currentColor" />
          <rect x="24" y="0" width="12" height="10" fill="currentColor" />
          <rect x="36" y="10" width="12" height="10" fill="currentColor" />
          <rect x="48" y="0" width="12" height="10" fill="currentColor" />
          <rect x="60" y="10" width="12" height="10" fill="currentColor" />
          <rect x="72" y="0" width="12" height="10" fill="currentColor" />
          <rect x="84" y="10" width="12" height="10" fill="currentColor" />
          <rect x="96" y="0" width="12" height="10" fill="currentColor" />
          <rect x="108" y="10" width="12" height="10" fill="currentColor" />
        </symbol>

        {/* 18. Barcode strip */}
        <symbol id="doodle-barcode" viewBox="0 0 96 36">
          <rect x="2" y="2" width="3" height="32" fill="currentColor" />
          <rect x="8" y="2" width="1.5" height="32" fill="currentColor" />
          <rect x="13" y="2" width="5" height="32" fill="currentColor" />
          <rect x="22" y="2" width="2" height="32" fill="currentColor" />
          <rect x="27" y="2" width="4" height="32" fill="currentColor" />
          <rect x="35" y="2" width="1.5" height="32" fill="currentColor" />
          <rect x="40" y="2" width="6" height="32" fill="currentColor" />
          <rect x="50" y="2" width="2" height="32" fill="currentColor" />
          <rect x="55" y="2" width="3.5" height="32" fill="currentColor" />
          <rect x="62" y="2" width="1.5" height="32" fill="currentColor" />
          <rect x="67" y="2" width="5" height="32" fill="currentColor" />
          <rect x="76" y="2" width="2" height="32" fill="currentColor" />
          <rect x="82" y="2" width="4" height="32" fill="currentColor" />
          <rect x="89" y="2" width="2.5" height="32" fill="currentColor" />
        </symbol>

        {/* 19. Hand-drawn XOXO */}
        <symbol id="doodle-xoxo" viewBox="0 0 112 36">
          <path
            d="M4 8 L20 28 M21 7 L3 29 M36 9 C44 8, 49 14, 48 21 C47 28, 39 30, 33 25 C28 19, 31 10, 37 9 M56 8 L72 28 M73 7 L55 29 M88 9 C97 8, 102 15, 100 22 C98 28, 90 30, 84 24 C80 18, 82 10, 89 9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </symbol>

        {/* 20. Scratchy marker scribble block */}
        <symbol id="doodle-scribble-block" viewBox="0 0 320 60" preserveAspectRatio="none">
          <path
            d="M6 12 L310 6 L12 24 L314 18 L8 36 L316 32 L10 48 L308 46 L18 55 L296 53"
            fill="none"
            stroke="currentColor"
            strokeWidth="18"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </symbol>

        {/* 21. Hand-drawn tick & X */}
        <symbol id="doodle-hand-tick" viewBox="0 0 28 28">
          <path
            d="M4 15 L11 22 L24 6"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </symbol>
        <symbol id="doodle-hand-x" viewBox="0 0 28 28">
          <path
            d="M5 6 L23 22 M23 5 L5 23"
            fill="none"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
        </symbol>

        {/* APEX Face Mascot Variants (5 hand-drawn SVG expressions, zero raster) */}
        <symbol id="face-idle" viewBox="0 0 64 64">
          <line x1="32" y1="6" x2="32" y2="14" stroke="#111111" strokeWidth="3" strokeLinecap="round" />
          <circle cx="32" cy="5" r="3" fill="#B91C2E" />
          <path d="M12 16 C22 14, 44 14, 52 17 C54 27, 54 41, 51 50 C40 52, 22 52, 13 49 C10 38, 10 25, 12 16 Z" fill="#F4F1EA" stroke="#111111" strokeWidth="3" strokeLinejoin="round" />
          <path d="M18 23 L46 22 L45 38 L19 39 Z" fill="#111111" />
          <rect x="23" y="27" width="5" height="6" fill="#F4F1EA" />
          <rect x="36" y="27" width="5" height="6" fill="#F4F1EA" />
          <path d="M25 44 Q32 47 39 44" fill="none" stroke="#111111" strokeWidth="2.6" strokeLinecap="round" />
        </symbol>

        <symbol id="face-thinking" viewBox="0 0 64 64">
          <path d="M32 6 Q36 9 32 14" fill="none" stroke="#111111" strokeWidth="3" strokeLinecap="round" />
          <circle cx="32" cy="5" r="3" fill="#111111" />
          <path d="M12 16 C22 14, 44 14, 52 17 C54 27, 54 41, 51 50 C40 52, 22 52, 13 49 C10 38, 10 25, 12 16 Z" fill="#F4F1EA" stroke="#111111" strokeWidth="3" strokeLinejoin="round" />
          <path d="M18 23 L46 22 L45 38 L19 39 Z" fill="#111111" />
          <rect x="25" y="25" width="5" height="4" fill="#F4F1EA" />
          <rect x="38" y="25" width="5" height="4" fill="#F4F1EA" />
          <path d="M24 44 Q28 42 32 44 T40 44" fill="none" stroke="#111111" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M51 11 Q56 8 54 14 Q59 12 56 18" fill="none" stroke="#B91C2E" strokeWidth="2.2" strokeLinecap="round" />
        </symbol>

        <symbol id="face-verifying" viewBox="0 0 64 64">
          <line x1="32" y1="6" x2="32" y2="14" stroke="#111111" strokeWidth="3" strokeLinecap="round" />
          <circle cx="32" cy="5" r="3" fill="#111111" />
          <path d="M12 16 C22 14, 44 14, 52 17 C54 27, 54 41, 51 50 C40 52, 22 52, 13 49 C10 38, 10 25, 12 16 Z" fill="#F4F1EA" stroke="#111111" strokeWidth="3" strokeLinejoin="round" />
          <path d="M18 23 L46 22 L45 38 L19 39 Z" fill="#111111" />
          <line x1="22" y1="30" x2="29" y2="30" stroke="#F4F1EA" strokeWidth="3" strokeLinecap="round" />
          <line x1="35" y1="30" x2="42" y2="30" stroke="#F4F1EA" strokeWidth="3" strokeLinecap="round" />
          <line x1="25" y1="45" x2="39" y2="44" stroke="#111111" strokeWidth="2.6" strokeLinecap="round" />
        </symbol>

        <symbol id="face-failed" viewBox="0 0 64 64">
          <line x1="32" y1="6" x2="32" y2="14" stroke="#B91C2E" strokeWidth="3" strokeLinecap="round" />
          <circle cx="32" cy="5" r="3.2" fill="#B91C2E" />
          <path d="M12 16 C22 14, 44 14, 52 17 C54 27, 54 41, 51 50 C40 52, 22 52, 13 49 C10 38, 10 25, 12 16 Z" fill="#F4F1EA" stroke="#B91C2E" strokeWidth="3" strokeLinejoin="round" />
          <path d="M18 23 L46 22 L45 38 L19 39 Z" fill="#111111" />
          <path d="M22 27 L28 33 M28 27 L22 33 M36 27 L42 33 M42 27 L36 33" stroke="#F4F1EA" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M23 46 L28 42 L33 46 L38 42 L42 45" fill="none" stroke="#B91C2E" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </symbol>

        <symbol id="face-restored" viewBox="0 0 64 64">
          <line x1="32" y1="6" x2="32" y2="14" stroke="#111111" strokeWidth="3" strokeLinecap="round" />
          <circle cx="32" cy="5" r="3" fill="#B91C2E" />
          <path d="M12 16 C22 14, 44 14, 52 17 C54 27, 54 41, 51 50 C40 52, 22 52, 13 49 C10 38, 10 25, 12 16 Z" fill="#F4F1EA" stroke="#111111" strokeWidth="3" strokeLinejoin="round" />
          <path d="M18 23 L46 22 L45 38 L19 39 Z" fill="#111111" />
          <path d="M22 32 Q25 27 29 32 M35 32 Q39 27 42 32" fill="none" stroke="#F4F1EA" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M23 42 Q32 49 41 42" fill="none" stroke="#B91C2E" strokeWidth="2.8" strokeLinecap="round" />
        </symbol>
      </defs>
    </svg>
  );
}

export function Doodle({
  id,
  className = "",
}: {
  id: string;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={`pointer-events-none select-none ${className}`}
    >
      <use href={`#${id}`} />
    </svg>
  );
}

export function PaperOverlay() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[5] overflow-hidden"
    >
      {/* Low-opacity SVG paper grain pattern */}
      <svg className="w-full h-full opacity-[0.07] mix-blend-multiply" width="100%" height="100%">
        <defs>
          <pattern id="paper-grain-pat" width="180" height="180" patternUnits="userSpaceOnUse">
            <rect width="180" height="180" filter="url(#grain-filter)" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#paper-grain-pat)" />
      </svg>

      {/* Subtle corner photocopy edge vignette */}
      <div className="paper-vignette absolute inset-0" />

      {/* Two faint coffee-ring & fold-crease marks */}
      <svg
        viewBox="0 0 120 120"
        className="hidden md:block absolute top-16 right-8 w-28 h-28 text-[#2A2A2A] opacity-[0.09] -rotate-12"
      >
        <circle cx="60" cy="60" r="44" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="18 6 42 5" />
        <circle cx="58" cy="62" r="42" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="30 12" />
      </svg>

      <svg
        viewBox="0 0 1440 20"
        preserveAspectRatio="none"
        className="hidden md:block absolute top-1/2 left-0 w-full h-5 text-[#2A2A2A] opacity-[0.08]"
      >
        <line x1="0" y1="10" x2="1440" y2="12" stroke="currentColor" strokeWidth="1" strokeDasharray="12 6" />
      </svg>
    </div>
  );
}
