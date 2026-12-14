export interface SpecimenFontCandidate {
  id: string;
  role: "display" | "print" | "stamp";
  family: string;
  file: string;
  license: "SIL OFL 1.1" | "Apache 2.0";
  notes: string;
}

export const LEGIBILITY_TEST_STRING =
  "Il1 O0 470 / 473 5.75 ms 0.003 TUI 3.13 qambar.me work.qambar@gmail.com github.com/Qambar-dev-0207/Apex";

export const REQUIRED_GLYPHS = ["@", "/", "-", ".", "_", "I", "l", "1", "O", "0", "T", "U"] as const;

export const SPECIMEN_CANDIDATES: readonly SpecimenFontCandidate[] = [
  {
    id: "caveat-brush",
    role: "display",
    family: "SpecimenCaveatBrush",
    file: "/fonts/specimen/CaveatBrush-Regular.ttf",
    license: "SIL OFL 1.1",
    notes: "Brush pen display — natural thicker stroke, mixed case",
  },
  {
    id: "permanent-marker",
    role: "display",
    family: "SpecimenPermanentMarker",
    file: "/fonts/specimen/PermanentMarker-Regular.ttf",
    license: "Apache 2.0",
    notes: "All-caps marker — Apache 2.0 (non-OFL) and case collapsed",
  },
  {
    id: "covered-by-your-grace",
    role: "display",
    family: "SpecimenCoveredByYourGrace",
    file: "/fonts/specimen/CoveredByYourGrace-Regular.ttf",
    license: "SIL OFL 1.1",
    notes: "Loose felt-tip display — mixed case",
  },
  {
    id: "nanum-pen-script",
    role: "display",
    family: "SpecimenNanumPenScript",
    file: "/fonts/specimen/NanumPenScript-Regular.ttf",
    license: "SIL OFL 1.1",
    notes: "Slim fountain pen — 3.2MB full TTF (Korean + Latin)",
  },
  {
    id: "patrick-hand",
    role: "print",
    family: "SpecimenPatrickHand",
    file: "/fonts/specimen/PatrickHand-Regular.ttf",
    license: "SIL OFL 1.1",
    notes: "Neat felt print — balanced ascenders and clear punctuation",
  },
  {
    id: "kalam",
    role: "print",
    family: "SpecimenKalam",
    file: "/fonts/specimen/Kalam-Regular.ttf",
    license: "SIL OFL 1.1",
    notes: "Ballpoint handwritten print — mixed case with distinct glyphs",
  },
  {
    id: "gaegu",
    role: "print",
    family: "SpecimenGaegu",
    file: "/fonts/specimen/Gaegu-Regular.ttf",
    license: "SIL OFL 1.1",
    notes: "Rounded technical print — 3.1MB full TTF (Korean + Latin)",
  },
  {
    id: "architects-daughter",
    role: "print",
    family: "SpecimenArchitectsDaughter",
    file: "/fonts/specimen/ArchitectsDaughter-Regular.ttf",
    license: "SIL OFL 1.1",
    notes: "All-caps drafting print — check I vs l & lowercase support",
  },
  {
    id: "special-elite",
    role: "stamp",
    family: "SpecimenSpecialElite",
    file: "/fonts/specimen/SpecialElite-Regular.ttf",
    license: "Apache 2.0",
    notes: "Distressed rubber-stamp typewriter exception",
  },
];
