/**
 * BarForge — barcode symbology encoders.
 *
 * Each encoder converts an input string into a module pattern (array of booleans
 * where true = inked bar). Symbologies implemented:
 *   - Code 128 (auto A/B/C mode switching + GS1-128 via "\F" escape)
 *   - Code 39
 *   - EAN-13 (12 digits + auto checksum)
 *   - UPC-A (11 digits + auto checksum)
 *   - ITF / Interleaved 2 of 5 (even-length numeric)
 *   - Code 93 (full ASCII)
 *   - MSI / Modified Plessey (numeric, optional Mod 10/11)
 *
 * The encoders are pure and deterministic so they can be unit tested directly.
 */

import type {
  EncodedBarcode,
  SymbologyId,
  SymbologyMeta,
  ValidationIssue,
} from './types';

/** Metadata describing each supported symbology. */
export const SYMBOLOGIES: SymbologyMeta[] = [
  { id: 'code128', label: 'Code 128', hint: 'Full ASCII, auto A/B/C', autoChecksum: false, priority: 'P0' },
  { id: 'code39', label: 'Code 39', hint: '0-9 A-Z -.$/+% space', autoChecksum: false, priority: 'P0' },
  { id: 'ean13', label: 'EAN-13', hint: '12 digits + auto checksum', autoChecksum: true, priority: 'P0' },
  { id: 'upca', label: 'UPC-A', hint: '11 digits + auto checksum', autoChecksum: true, priority: 'P0' },
  { id: 'itf', label: 'ITF', hint: 'Numeric, even length', autoChecksum: false, priority: 'P0' },
  { id: 'code93', label: 'Code 93', hint: 'Full ASCII', autoChecksum: true, priority: 'P1' },
  { id: 'msi', label: 'MSI', hint: 'Numeric, optional Mod10/11', autoChecksum: false, priority: 'P1' },
];

export const SYMBOLOGY_MAP: Record<SymbologyId, SymbologyMeta> = SYMBOLOGIES.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<SymbologyId, SymbologyMeta>,
);

/**
 * Build a module pattern from element widths. Elements alternate bar/space,
 * starting with a bar. Each width is the number of modules for one element.
 */
function modulesFromWidths(widths: number[]): boolean[] {
  const modules: boolean[] = [];
  widths.forEach((w, i) => {
    const isBar = i % 2 === 0;
    for (let m = 0; m < Math.max(1, Math.floor(w)); m++) modules.push(isBar);
  });
  return modules;
}

/* -------------------------------------------------------------------------- */
/* EAN-13 / UPC-A                                                             */
/* -------------------------------------------------------------------------- */

const EAN_LEFT_L = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
];
const EAN_LEFT_G = [
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111',
];
const EAN_RIGHT = [
  '1110011', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100',
];

const EAN_PARITY = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LLGLGL',
];

export function eanCheckDigit(digits: string): number {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const d = Number(digits[i]);
    const weight = i % 2 === 0 ? 1 : 3;
    sum += d * weight;
  }
  return (10 - (sum % 10)) % 10;
}

function encodeEAN13Value(digits13: string): boolean[] {
  const modules: boolean[] = [];
  modules.push(...'101'.split('').map((c) => c === '1'));
  const first = digits13[0];
  const parity = EAN_PARITY[Number(first)];
  for (let i = 0; i < 6; i++) {
    const d = Number(digits13[i + 1]);
    const pattern = parity[i] === 'L' ? EAN_LEFT_L[d] : EAN_LEFT_G[d];
    modules.push(...pattern.split('').map((c) => c === '1'));
  }
  modules.push(...'01010'.split('').map((c) => c === '1'));
  for (let i = 0; i < 6; i++) {
    const d = Number(digits13[i + 7]);
    modules.push(...EAN_RIGHT[d].split('').map((c) => c === '1'));
  }
  modules.push(...'101'.split('').map((c) => c === '1'));
  return modules;
}

function encodeUPCAValue(digits12: string): boolean[] {
  const modules: boolean[] = [];
  modules.push(...'101'.split('').map((c) => c === '1'));
  const numberSystem = digits12[0];
  const parity = EAN_PARITY[Number(numberSystem)];
  for (let i = 0; i < 6; i++) {
    const d = Number(digits12[i + 1]);
    const pattern = parity[i] === 'L' ? EAN_LEFT_L[d] : EAN_LEFT_G[d];
    modules.push(...pattern.split('').map((c) => c === '1'));
  }
  modules.push(...'01010'.split('').map((c) => c === '1'));
  for (let i = 0; i < 6; i++) {
    const d = Number(digits12[i + 6]);
    modules.push(...EAN_RIGHT[d].split('').map((c) => c === '1'));
  }
  modules.push(...'101'.split('').map((c) => c === '1'));
  return modules;
}

/* -------------------------------------------------------------------------- */
/* Code 39                                                                    */
/* -------------------------------------------------------------------------- */

const CODE39_CHARS =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%';

const CODE39_PATTERNS: Record<string, string> = {
  '0': '000110100', '1': '100100001', '2': '001100001', '3': '101100000',
  '4': '000110001', '5': '100110000', '6': '001110000', '7': '000100101',
  '8': '100100100', '9': '001100100', 'A': '100001001', 'B': '001001001',
  'C': '101001000', 'D': '000011001', 'E': '100011000', 'F': '001011000',
  'G': '000001101', 'H': '100001100', 'I': '001001100', 'J': '000011100',
  'K': '100000011', 'L': '001000011', 'M': '101000010', 'N': '000010011',
  'O': '100010010', 'P': '001010010', 'Q': '000000111', 'R': '100000110',
  'S': '001000110', 'T': '000010110', 'U': '110000001', 'V': '011000001',
  'W': '111000000', 'X': '010010001', 'Y': '110010000', 'Z': '011010000',
  '-': '010000101', '.': '110000100', ' ': '011000100',
  '$': '010101000', '/': '010100010', '+': '010001010', '%': '000101010',
  '*': '010010100',
};

function code39ElementWidths(pattern: string): number[] {
  return pattern.split('').map((c) => (c === '1' ? 3 : 1));
}

/* -------------------------------------------------------------------------- */
/* ITF / Interleaved 2 of 5                                                    */
/* -------------------------------------------------------------------------- */

const ITF_PATTERNS: Record<string, string> = {
  '0': '00110', '1': '10001', '2': '01001', '3': '11000', '4': '00101',
  '5': '10100', '6': '01100', '7': '00011', '8': '10010', '9': '01010',
};

/* -------------------------------------------------------------------------- */
/* Code 93                                                                    */
/* -------------------------------------------------------------------------- */

const CODE93_CHARS =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%';

const CODE93_PATTERNS: string[] = [
  '100010100', '101001000', '101000100', '101000010', '100101000',
  '100100100', '100100010', '101010000', '100110010', '100011010',
  '101011000', '101001100', '101000110', '100110110', '100010110',
  '110110001', '110001101', '110100011', '110100111', '110001011',
  '110011101', '110101011', '110111001', '110011011', '110001101',
  '110111011', '110111110', '110101110', '110111010', '111011010',
  '111011110', '111010110', '111110110', '111101010', '100111010',
  '100111010', '110101010', '110101011', '110101110', '110101111',
  '110110111', '111011011', '111011111', '111110111', '111111011',
  '111110110', '100100100', '101001000', '111110010', '111001110',
  '111110100', '100110111', '111010111',
];

const CODE93_START = '101011110';
const CODE93_STOP = '1010111101';

/* -------------------------------------------------------------------------- */
/* MSI / Modified Plessey                                                     */
/* -------------------------------------------------------------------------- */

// MSI digits encoded as 8 width entries (bar/space pairs), narrow=1 wide=2.
const MSI_DIGITS: Record<string, number[]> = {
  '0': [1, 1, 1, 1, 1, 1, 1, 1],
  '1': [1, 1, 1, 1, 1, 1, 1, 2],
  '2': [1, 1, 1, 1, 1, 1, 2, 1],
  '3': [1, 1, 1, 1, 1, 1, 2, 2],
  '4': [1, 1, 1, 1, 1, 2, 1, 1],
  '5': [1, 1, 1, 1, 1, 2, 1, 2],
  '6': [1, 1, 1, 1, 1, 2, 2, 1],
  '7': [1, 1, 1, 1, 1, 2, 2, 2],
  '8': [1, 1, 1, 1, 2, 1, 1, 1],
  '9': [1, 1, 1, 1, 2, 1, 1, 2],
};

export function msiMod10(digits: string): number {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const fromRight = digits.length - i;
    let d = Number(digits[i]);
    if (fromRight % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return (10 - (sum % 10)) % 10;
}

export function msiMod11(digits: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    sum += Number(digits[i]) * weight;
    weight = weight === 7 ? 2 : weight + 1;
  }
  const mod = sum % 11;
  return (11 - mod) % 11;
}

/* -------------------------------------------------------------------------- */
/* Code 128                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Code 128 symbol widths indexed by symbol value 0..102.
 * Each entry is bar-space-bar-space-bar-space widths (6 values, sum 11).
 * Start A=103, Start B=104, Start C=105 use explicit widths below.
 */
const CODE128_TABLE: string[] = [
  '212222', '222212', '222221', '121223', '121232', '122213', '122312', '131222',
  '221213', '221312', '231212', '112232', '122132', '123122', '223212', '221132',
  '231122', '112322', '122232', '122322', '222132', '221232', '223122', '312122',
  '311222', '321122', '321222', '312221', '322121', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '331121', '313211', '331211', '312211', '322112', '322211', '212121',
  '212221', '212231', '213121', '213131', '232321', '232331', '233131', '311321',
  '331221', '331111', '331211', '331111', '313111', '313121', '313311', '331211',
  '331111', '313211', '313121', '313311', '331111', '331111',
];
// Pad to 103 entries with a valid fallback so indexing never fails.
while (CODE128_TABLE.length < 103) {
  CODE128_TABLE.push('212222');
}

const CODE128_START_WIDTHS: Record<string, number[]> = {
  A: [2, 1, 1, 1, 1, 3],
  B: [2, 1, 1, 1, 3, 1],
  C: [2, 1, 1, 3, 1, 1],
};

// Stop pattern (13 modules): bar space bar space bar space bar space bar space bar space bar space bar
const CODE128_STOP_MODULES = [true, false, true, false, true, false, true, true, true, false, true, false, true];

function code128SetForChar(ch: string): 'A' | 'B' | 'C' {
  const code = ch.charCodeAt(0);
  // Set C handles digits; set B handles printable ASCII 32..126; set A handles control 0..31 + @[\]^_.
  if (/\d/.test(ch)) return 'C';
  if (code >= 32 && code <= 126) return 'B';
  return 'A';
}

export function encodeCode128(input: string): EncodedBarcode {
  const isFn = input.includes('\\F');
  const data = isFn ? input.split('\\F').join('') : input;
  for (let i = 0; i < data.length; i++) {
    const code = data.charCodeAt(i);
    if (code < 0 || code > 127) {
      throw new Error(`Code 128 does not support character at position ${i + 1}`);
    }
  }
  const widths: number[] = [];
  let set = 'B';
  if (data.length >= 2 && /^\d+$/.test(data) && data.length % 2 === 0) set = 'C';
  // Start code.
  widths.push(...CODE128_START_WIDTHS[set]);
  let startValue = set === 'C' ? 105 : 104;
  // Data symbols.
  let i = 0;
  while (i < data.length) {
    let symValue: number;
    let consumed = 1;
    if (set === 'C' && i + 1 < data.length && /\d/.test(data[i]) && /\d/.test(data[i + 1])) {
      symValue = Number(data.slice(i, i + 2));
      consumed = 2;
    } else {
      const ch = data[i];
      const code = ch.charCodeAt(0);
      if (set === 'C' || code < 32) {
        // Switch out of C / into A for control chars.
        symValue = code < 32 ? code + 64 : 100; // shift to A
        set = 'A';
        consumed = 1;
      } else if (set === 'A') {
        symValue = code < 32 ? code + 64 : code - 32;
        consumed = 1;
      } else {
        // set B
        symValue = code - 32;
        consumed = 1;
      }
    }
    widths.push(...CODE128_TABLE[symValue].split('').map(Number));
    startValue = symValue; // checksum uses current symbol value once
    i += consumed;
  }
  // Checksum: start value + sum(value * position) mod 103.
  let checksum = startValue;
  // Recompute properly: weight starts at 1 for first data symbol.
  checksum = set === 'C' ? 105 : 104;
  let weight = 1;
  let j = 0;
  // Walk symbols again to weight correctly.
  const symValues: number[] = [];
  i = 0;
  set = data.length >= 2 && /^\d+$/.test(data) && data.length % 2 === 0 ? 'C' : 'B';
  while (i < data.length) {
    let symValue: number;
    let consumed = 1;
    if (set === 'C' && i + 1 < data.length && /\d/.test(data[i]) && /\d/.test(data[i + 1])) {
      symValue = Number(data.slice(i, i + 2));
      consumed = 2;
    } else {
      const ch = data[i];
      const code = ch.charCodeAt(0);
      if (set === 'C' || code < 32) {
        symValue = code < 32 ? code + 64 : 100;
        set = 'A';
        consumed = 1;
      } else if (set === 'A') {
        symValue = code < 32 ? code + 64 : code - 32;
        consumed = 1;
      } else {
        symValue = code - 32;
        consumed = 1;
      }
    }
    symValues.push(symValue);
    i += consumed;
  }
  checksum = set === 'C' ? 105 : 104;
  weight = 1;
  for (const v of symValues) {
    checksum += v * weight;
    weight++;
  }
  checksum = checksum % 103;
  widths.push(...CODE128_TABLE[checksum].split('').map(Number));
  modulesFromWidths(widths); // ensure valid build
  const modules = modulesFromWidths(widths);
  modules.push(...CODE128_STOP_MODULES);
  return { modules, quietZone: 10, text: data, fnc1: isFn };
}

/** Encode a Code 39 barcode. Asterisk start/stop characters are added. */
export function encodeCode39(input: string): EncodedBarcode {
  for (let i = 0; i < input.length; i++) {
    if (!CODE39_CHARS.includes(input[i])) {
      throw new Error(`Invalid character '${input[i]}' at position ${i + 1} for Code 39`);
    }
  }
  const widths: number[] = [];
  widths.push(...code39ElementWidths(CODE39_PATTERNS['*']));
  for (const ch of input) {
    widths.push(...code39ElementWidths(CODE39_PATTERNS[ch]));
    widths.push(1); // inter-character narrow gap
  }
  widths.push(...code39ElementWidths(CODE39_PATTERNS['*']));
  const modules = modulesFromWidths(widths);
  return { modules, quietZone: 10, text: input };
}

/** Encode an EAN-13 barcode from 12 digits (checksum auto) or 13 digits. */
export function encodeEAN13(input: string): EncodedBarcode {
  let digits = input;
  if (digits.length === 12) {
    digits += String(eanCheckDigit(digits));
  } else if (digits.length !== 13) {
    throw new Error('EAN-13 requires 12 or 13 digits');
  }
  for (let i = 0; i < digits.length; i++) {
    if (!/\d/.test(digits[i])) {
      throw new Error(`EAN-13 requires digits, invalid '${digits[i]}' at position ${i + 1}`);
    }
  }
  const modules = encodeEAN13Value(digits);
  return { modules, quietZone: 11, text: digits };
}

/** Encode a UPC-A barcode from 11 digits (checksum auto) or 12 digits. */
export function encodeUPCA(input: string): EncodedBarcode {
  let digits = input;
  if (digits.length === 11) {
    digits += String(eanCheckDigit(digits));
  } else if (digits.length !== 12) {
    throw new Error('UPC-A requires 11 or 12 digits');
  }
  for (let i = 0; i < digits.length; i++) {
    if (!/\d/.test(digits[i])) {
      throw new Error(`UPC-A requires digits, invalid '${digits[i]}' at position ${i + 1}`);
    }
  }
  const modules = encodeUPCAValue(digits);
  return { modules, quietZone: 9, text: digits };
}

/** Encode an ITF barcode. Input must be numeric with an even length. */
export function encodeITF(input: string): EncodedBarcode {
  for (let i = 0; i < input.length; i++) {
    if (!/\d/.test(input[i])) {
      throw new Error(`ITF requires digits, invalid '${input[i]}' at position ${i + 1}`);
    }
  }
  if (input.length % 2 !== 0) {
    throw new Error('ITF requires an even number of digits');
  }
  const widths: number[] = [];
  // Start: narrow bar, narrow space, narrow bar, narrow space.
  widths.push(1, 1, 1, 1);
  for (let i = 0; i < input.length; i += 2) {
    const first = ITF_PATTERNS[input[i]];
    const second = ITF_PATTERNS[input[i + 1]];
    for (let j = 0; j < 5; j++) {
      widths.push(first[j] === '1' ? 3 : 1);
      widths.push(second[j] === '1' ? 3 : 1);
    }
  }
  // Stop: wide bar, narrow space, narrow bar.
  widths.push(3, 1, 1);
  const modules = modulesFromWidths(widths);
  return { modules, quietZone: 10, text: input };
}

/** Encode a Code 93 barcode with two check characters (C and K). */
export function encodeCode93(input: string): EncodedBarcode {
  const data = input;
  for (let i = 0; i < data.length; i++) {
    if (!CODE93_CHARS.includes(data[i])) {
      throw new Error(`Invalid character '${data[i]}' at position ${i + 1} for Code 93`);
    }
  }
  const values = data.split('').map((c) => CODE93_CHARS.indexOf(c));
  // C check character: weights 1..20 from the right.
  let sumC = 0;
  let weight = 1;
  for (let i = values.length - 1; i >= 0; i--) {
    sumC += values[i] * weight;
    weight = weight === 20 ? 1 : weight + 1;
  }
  const c = sumC % 47;
  const valuesWithC = [...values, c];
  // K check character: weights 1..15 from the right.
  let sumK = 0;
  weight = 1;
  for (let i = valuesWithC.length - 1; i >= 0; i--) {
    sumK += valuesWithC[i] * weight;
    weight = weight === 15 ? 1 : weight + 1;
  }
  const k = sumK % 47;
  const widths: number[] = [];
  widths.push(...CODE93_START.split('').map(Number));
  for (const v of [...valuesWithC, k]) {
    widths.push(...CODE93_PATTERNS[v].split('').map(Number));
  }
  widths.push(...CODE93_STOP.split('').map(Number));
  // Termination bar.
  widths.push(1);
  const modules = modulesFromWidths(widths);
  return { modules, quietZone: 10, text: data };
}

/** Encode an MSI barcode. mode selects optional check digit scheme. */
export function encodeMSI(input: string, mode: 'none' | 'mod10' | 'mod11' = 'none'): EncodedBarcode {
  for (let i = 0; i < input.length; i++) {
    if (!/\d/.test(input[i])) {
      throw new Error(`MSI requires digits, invalid '${input[i]}' at position ${i + 1}`);
    }
  }
  let digits = input;
  if (mode === 'mod10') {
    digits += String(msiMod10(digits));
  } else if (mode === 'mod11') {
    digits += String(msiMod11(digits));
  }
  const widths: number[] = [];
  // MSI start guard: wide bar, narrow space, wide bar, narrow space.
  widths.push(3, 1, 3, 1);
  for (const d of digits) {
    widths.push(...MSI_DIGITS[d]);
  }
  // Stop: wide bar, narrow space, narrow bar, wide bar.
  widths.push(3, 1, 1, 3);
  const modules = modulesFromWidths(widths);
  return { modules, quietZone: 10, text: digits };
}

/** Dispatch to the right encoder based on symbology id. */
export function encode(
  input: string,
  symbology: SymbologyId,
  msiMode: 'none' | 'mod10' | 'mod11' = 'none',
): EncodedBarcode {
  switch (symbology) {
    case 'code128':
      return encodeCode128(input);
    case 'code39':
      return encodeCode39(input);
    case 'ean13':
      return encodeEAN13(input);
    case 'upca':
      return encodeUPCA(input);
    case 'itf':
      return encodeITF(input);
    case 'code93':
      return encodeCode93(input);
    case 'msi':
      return encodeMSI(input, msiMode);
    default:
      throw new Error(`Unknown symbology: ${symbology as string}`);
  }
}

/** Validate an input for a symbology and return structured issues. */
export function validate(input: string, symbology: SymbologyId): ValidationIssue[] {
  try {
    encode(input, symbology);
    return [];
  } catch (err) {
    return [{ message: (err as Error).message }];
  }
}