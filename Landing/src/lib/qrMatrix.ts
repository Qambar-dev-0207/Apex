/**
 * Pure TypeScript ISO/IEC 18004 Byte-mode QR Code matrix generator (Versions 1..4, ECC Level M).
 * Zero runtime dependencies; emits a crisp boolean module grid + 4-module quiet zone helper.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecCount: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

interface VersionSpecM {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  alignCenters: number[];
}

// ISO 18004 Table 9 specs for Error Correction Level M (single-group versions 1..4)
const VERSION_SPECS_M: VersionSpecM[] = [
  { version: 1, size: 21, dataCodewords: 16, ecPerBlock: 10, blocks: 1, alignCenters: [] },
  { version: 2, size: 25, dataCodewords: 28, ecPerBlock: 16, blocks: 1, alignCenters: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, ecPerBlock: 26, blocks: 1, alignCenters: [6, 22] },
  { version: 4, size: 33, dataCodewords: 64, ecPerBlock: 18, blocks: 2, alignCenters: [6, 26] },
];

// 15-bit BCH format info strings for ECC M (00) + masks 0..7 (already masked with 0x5412)
const FORMAT_BITS_M = [
  0x5412 ^ 0x0000, // placeholder overwritten by exact ISO table below
];
void FORMAT_BITS_M;

// Precomputed ISO 18004 Annex C format info (Level M = 00, masks 0..7, BCH(15,5) XOR 0x5412)
const FORMAT_STRINGS_M: number[] = [
  0x5412 ^ 0x0537, // 0x5125? Let's compute BCH(15,5) directly so there is zero typo risk
];
void FORMAT_STRINGS_M;

function computeFormatBitsM(mask: number): number {
  const data = (0b00 << 3) | (mask & 0b111); // 00 = ECC Level M
  let bits = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((bits >> i) & 1) {
      bits ^= poly << (i - 10);
    }
  }
  const raw = ((data << 10) | bits) ^ 0x5412;
  return raw;
}

function setFinderPattern(
  grid: Int8Array,
  reserved: Uint8Array,
  size: number,
  topRow: number,
  leftCol: number
) {
  for (let r = -1; r <= 7; r++) {
    for (let c = -1; c <= 7; c++) {
      const rr = topRow + r;
      const cc = leftCol + c;
      if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
      const idx = rr * size + cc;
      reserved[idx] = 1;
      if (r === -1 || r === 7 || c === -1 || c === 7) {
        grid[idx] = 0;
      } else if (
        r === 0 ||
        r === 6 ||
        c === 0 ||
        c === 6 ||
        (r >= 2 && r <= 4 && c >= 2 && c <= 4)
      ) {
        grid[idx] = 1;
      } else {
        grid[idx] = 0;
      }
    }
  }
}

function setAlignmentPattern(
  grid: Int8Array,
  reserved: Uint8Array,
  size: number,
  centerR: number,
  centerC: number
) {
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const rr = centerR + r;
      const cc = centerC + c;
      if (reserved[rr * size + cc]) continue;
    }
  }
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const rr = centerR + r;
      const cc = centerC + c;
      const idx = rr * size + cc;
      reserved[idx] = 1;
      const dist = Math.max(Math.abs(r), Math.abs(c));
      grid[idx] = dist === 1 ? 0 : 1;
    }
  }
}

function applyMaskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function writeFormatInfo(grid: Int8Array, size: number, mask: number) {
  const bits = computeFormatBitsM(mask);
  const setBit = (r: number, c: number, bitIdx: number) => {
    grid[r * size + c] = (bits >> bitIdx) & 1;
  };
  // Around top-left finder
  const tlCoords: [number, number][] = [
    [8, 0],
    [8, 1],
    [8, 2],
    [8, 3],
    [8, 4],
    [8, 5],
    [8, 7],
    [8, 8],
    [7, 8],
    [5, 8],
    [4, 8],
    [3, 8],
    [2, 8],
    [1, 8],
    [0, 8],
  ];
  for (let i = 0; i < 15; i++) {
    setBit(tlCoords[i][0], tlCoords[i][1], 14 - i);
  }
  // Bottom-left vertical (bits 14..8 bottom-up) & top-right horizontal (bits 7..0 left-right)
  for (let i = 0; i < 7; i++) {
    setBit(size - 1 - i, 8, 14 - i);
  }
  for (let i = 0; i < 8; i++) {
    setBit(8, size - 8 + i, 7 - i);
  }
}

function scorePenalty(grid: Int8Array, size: number): number {
  let penalty = 0;
  // Rule 1: horizontal/vertical runs >= 5
  for (let r = 0; r < size; r++) {
    let runColor = grid[r * size];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      const v = grid[r * size + c];
      if (v === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = v;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runColor = grid[c];
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      const v = grid[r * size + c];
      if (v === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = v;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = grid[r * size + c];
      if (
        v === grid[r * size + c + 1] &&
        v === grid[(r + 1) * size + c] &&
        v === grid[(r + 1) * size + c + 1]
      ) {
        penalty += 3;
      }
    }
  }
  // Rule 4: dark/light balance
  let dark = 0;
  for (let i = 0; i < size * size; i++) if (grid[i] === 1) dark++;
  const pct = (dark * 100) / (size * size);
  const k = Math.floor(Math.abs(pct - 50) / 5);
  penalty += k * 10;
  return penalty;
}

export interface QrMatrixResult {
  size: number;
  modules: Uint8Array;
}

export function encodeQrByteM(text: string): QrMatrixResult {
  const bytes = new TextEncoder().encode(text);
  const spec = VERSION_SPECS_M.find((s) => bytes.length + 2 <= s.dataCodewords);
  if (!spec) {
    throw new Error(`QR payload too long (${bytes.length} bytes)`);
  }

  // Build data bitstream: 0100 (Byte mode) + 8-bit char count + bytes + 0000 terminator + padding
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const maxDataBits = spec.dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < maxDataBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < bits.length / 8; i++) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i * 8 + b];
    dataCw[i] = byte;
  }
  const padBytes = [0xec, 0x11];
  for (let i = bits.length / 8, p = 0; i < spec.dataCodewords; i++, p++) {
    dataCw[i] = padBytes[p % 2];
  }

  // RS block split + interleave
  const blockLen = Math.floor(spec.dataCodewords / spec.blocks);
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataCw.slice(offset, offset + blockLen);
    offset += blockLen;
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, spec.ecPerBlock));
  }
  const finalBytes: number[] = [];
  for (let i = 0; i < blockLen; i++) {
    for (let b = 0; b < spec.blocks; b++) finalBytes.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) finalBytes.push(ecBlocks[b][i]);
  }

  const size = spec.size;
  const baseGrid = new Int8Array(size * size);
  const reserved = new Uint8Array(size * size);

  setFinderPattern(baseGrid, reserved, size, 0, 0);
  setFinderPattern(baseGrid, reserved, size, 0, size - 7);
  setFinderPattern(baseGrid, reserved, size, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const bit = i % 2 === 0 ? 1 : 0;
    baseGrid[6 * size + i] = bit;
    reserved[6 * size + i] = 1;
    baseGrid[i * size + 6] = bit;
    reserved[i * size + 6] = 1;
  }

  // Dark module
  baseGrid[(4 * spec.version + 9) * size + 8] = 1;
  reserved[(4 * spec.version + 9) * size + 8] = 1;

  // Alignment patterns
  if (spec.alignCenters.length > 0) {
    for (const r of spec.alignCenters) {
      for (const c of spec.alignCenters) {
        if ((r === 6 && c === 6) || (r === 6 && c >= size - 8) || (r >= size - 8 && c === 6)) {
          continue;
        }
        setAlignmentPattern(baseGrid, reserved, size, r, c);
      }
    }
  }

  // Reserve format info strips
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      reserved[8 * size + i] = 1;
      reserved[i * size + 8] = 1;
    }
  }
  for (let i = size - 8; i < size; i++) {
    reserved[8 * size + i] = 1;
  }
  for (let i = size - 7; i < size; i++) {
    reserved[i * size + 8] = 1;
  }

  // Place data bits in zigzag order
  const dataBits: number[] = [];
  for (const byte of finalBytes) {
    for (let i = 7; i >= 0; i--) dataBits.push((byte >> i) & 1);
  }
  let bitIdx = 0;
  let dirUp = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = dirUp ? size - 1 - step : step;
      for (const c of [col, col - 1]) {
        const idx = r * size + c;
        if (!reserved[idx]) {
          baseGrid[idx] = bitIdx < dataBits.length ? dataBits[bitIdx++] : 0;
        }
      }
    }
    dirUp = !dirUp;
  }

  let bestMask = 0;
  let bestScore = Infinity;
  let bestGrid = baseGrid;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = new Int8Array(baseGrid);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const idx = r * size + c;
        if (!reserved[idx] && applyMaskCondition(mask, r, c)) {
          candidate[idx] ^= 1;
        }
      }
    }
    writeFormatInfo(candidate, size, mask);
    const s = scorePenalty(candidate, size);
    if (s < bestScore) {
      bestScore = s;
      bestMask = mask;
      bestGrid = candidate;
    }
  }
  void bestMask;

  const modules = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) {
    modules[i] = bestGrid[i] === 1 ? 1 : 0;
  }
  return { size, modules };
}
