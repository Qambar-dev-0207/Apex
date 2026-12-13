"use client";

/**
 * Pixel-exact 16x16 mascot renderer derived directly from
 * src/ui/pixel/sprites/mascot/*.json and src/ui/theme.py PIXEL_RGB_PALETTE.
 */

export type PixelMascotState = "analyzing" | "coding" | "determined" | "proud";

const PALETTE: Record<string, string | null> = {
  " ": null,
  ".": "#D7C6B2",
  "=": "#A08C78",
  "#": "#141820",
  "O": "#F5A524",
  "W": "#EDF0F3",
  "B": "#8D96FF",
  "G": "#3DDC97",
  "R": "#FF7A85",
  "C": "#8D96FF",
  "|": "#A08C78",
  "\\": "#EDF0F3",
  "/": "#EDF0F3",
  "A": "#EDF0F3",
  "P": "#EDF0F3",
  "E": "#EDF0F3",
  "X": "#EDF0F3",
};

const SPRITES: Record<PixelMascotState, string[]> = {
  analyzing: [
    "      OO        ",
    "      ||        ",
    "    ......   BBB",
    "   ........  BGR",
    "  .########. BGR",
    "  .#OO##OO#. BBB",
    "  .########. BBB",
    " ..========..   ",
    " .==========.   ",
    " .==#APEX#==.   ",
    " .==========.   ",
    "  .========.    ",
    "  .########.    ",
    "  .#..##..#.    ",
    "                ",
    "                ",
  ],
  coding: [
    "      OO        ",
    "      ||        ",
    "    ......      ",
    "   ........     ",
    "  .########.   B",
    "  .#OO##OO#.  BW",
    "  .########. BBB",
    " ..========. BBB",
    " .==========.BBB",
    " .==#APEX#==.BBB",
    " .==========.BBB",
    "  .========. BBB",
    "  .########.    ",
    "  .#..##..#.    ",
    "                ",
    "                ",
  ],
  determined: [
    "      OO        ",
    "      ||        ",
    "    ......      ",
    "   ........     ",
    "  .########.    ",
    "  .#\\####/#.    ",
    "  .#OO##OO#.    ",
    "  .########.    ",
    " ..========..   ",
    " .==========.   ",
    " .==#APEX#==.   ",
    " .==========.   ",
    "  .========.    ",
    "  .########.    ",
    "  .#..##..#.    ",
    "                ",
  ],
  proud: [
    "     OOOO       ",
    "      OO        ",
    "      ||        ",
    "    ......      ",
    "   ........     ",
    "  .########.    ",
    "  .#WW##WW#.    ",
    "  .########.    ",
    " ..========..   ",
    " .==========.   ",
    " .==#APEX#==.   ",
    " .==========.   ",
    "  .========.    ",
    "  .########.    ",
    "  .#..##..#.    ",
    "                ",
  ],
};

interface PixelMascotProps {
  state: PixelMascotState;
  scale?: 1 | 2 | 3;
}

export default function PixelMascot({ state, scale = 2 }: PixelMascotProps) {
  const grid = SPRITES[state];
  const size = 16 * scale;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-label={`APEX mascot state: ${state}`}
      role="img"
      className="shrink-0 block photocopy-img border border-[#EFEADB]"
    >
      {grid.map((row, y) =>
        row.split("").map((ch, x) => {
          const fill = PALETTE[ch];
          if (!fill) return null;
          return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} />;
        })
      )}
    </svg>
  );
}
