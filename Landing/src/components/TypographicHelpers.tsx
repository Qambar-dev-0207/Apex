import React from "react";

/**
 * Renders Instrument Serif display text with Georgia lining numerals for digits
 * so strings like "Windows 11", "470/473", and "3.13" distinguish '1' clearly from lowercase 'l'.
 */
export function SerifWithLiningNumerals({ text }: { text: string }) {
  const parts = text.split(/([0-9]+(?:[./][0-9]+)*)/g);
  return (
    <>
      {parts.map((part, idx) =>
        /^[0-9]/.test(part) ? (
          <span
            key={idx}
            style={{
              fontFamily: 'Georgia, "Times New Roman", serif',
              fontVariantNumeric: "lining-nums tabular-nums",
              fontSize: "0.86em",
              fontWeight: 500,
              letterSpacing: "0.01em",
            }}
          >
            {part}
          </span>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

/**
 * Renders handwritten margin captions while giving uppercase acronyms containing 'I' (e.g. TUI, API)
 * an unmistakable crossbar capital 'I' glyph so 'TUI' never reads as 'Tul'.
 */
export function HandNoteText({ text }: { text: string }) {
  const parts = text.split(/\b(TUI|API)\b/g);
  return (
    <>
      {parts.map((part, idx) =>
        part === "TUI" || part === "API" ? (
          <span
            key={idx}
            style={{
              fontFamily: 'Georgia, "Times New Roman", serif',
              fontWeight: 600,
              fontSize: "0.82em",
              letterSpacing: "0.05em",
            }}
          >
            {part}
          </span>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}
