/**
 * BarForge — batch generation (CSV, JSON, sequence) and ZIP packaging.
 */

import type { BatchRow, RenderedBarcode, SymbologyId } from './types';
import { encode } from './symbologies';
import { renderSVG, barcodeFileName } from './svgRenderer';
import type { RenderOptions } from './types';

/** Parse CSV text into rows using the first line as headers. */
export function parseCSV(csv: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = csv.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = splitCSVLine(lines[0]);
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const fields = splitCSVLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = fields[idx] !== undefined ? fields[idx] : '';
    });
    rows.push(row);
  }
  return { headers, rows };
}

/** Split a single CSV line respecting quoted fields. */
function splitCSVLine(line: string): string[] {
  const fields: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += c;
      }
    } else {
      if (c === ',') {
        fields.push(cur);
        cur = '';
      } else if (c === '"') {
        inQuotes = true;
      } else {
        cur += c;
      }
    }
  }
  fields.push(cur);
  return fields;
}

/** Parse JSON batch: an array of objects. */
export function parseJSONBatch(json: string): Record<string, string>[] {
  const parsed = JSON.parse(json);
  if (!Array.isArray(parsed)) {
    throw new Error('JSON batch must be an array of objects');
  }
  return parsed.map((item, i) => {
    if (item === null || typeof item !== 'object') {
      throw new Error(`JSON batch item ${i + 1} is not an object`);
    }
    const row: Record<string, string> = {};
    for (const key of Object.keys(item as Record<string, unknown>)) {
      row[key] = String((item as Record<string, unknown>)[key]);
    }
    return row;
  });
}

/** Generate sequence values from config. */
export interface SequenceConfig {
  prefix: string;
  start: number;
  end: number;
  increment: number;
  pad: number;
  suffix: string;
}

export function generateSequence(config: SequenceConfig): string[] {
  const values: string[] = [];
  const pad = Math.max(0, config.pad);
  for (let v = config.start; v <= config.end; v += config.increment) {
    const num = String(v).padStart(pad, '0');
    values.push(`${config.prefix}${num}${config.suffix}`);
  }
  return values;
}

/** Default sequence config matching AT-07 (SKU-001..SKU-005). */
export const DEFAULT_SEQUENCE: SequenceConfig = {
  prefix: 'SKU-',
  start: 1,
  end: 5,
  increment: 1,
  pad: 3,
  suffix: '',
};

/** Build batch rows from values, optional per-row symbology and labels. */
export function buildBatchRows(
  values: string[],
  options: { symbology?: SymbologyId; labelPrefix?: string } = {},
): BatchRow[] {
  return values.map((value, i) => ({
    value,
    symbology: options.symbology,
    label: `${options.labelPrefix ?? 'Item'}${i + 1}`,
  }));
}

/** Render a batch of rows into RenderedBarcode entries. */
export function renderBatch(
  rows: BatchRow[],
  opts: RenderOptions,
  msiMode: 'none' | 'mod10' | 'mod11' = 'none',
): RenderedBarcode[] {
  return rows.map((row) => {
    const symbology = row.symbology ?? 'code128';
    let svg = '';
    let error: ValidationIssueLike | undefined;
    try {
      const encoded = encode(row.value, symbology, msiMode);
      svg = renderSVG(encoded, opts);
    } catch (err) {
      error = { message: (err as Error).message };
    }
    return {
      label: row.label,
      symbology,
      value: row.value,
      svg,
      fileName: barcodeFileName(row.label, symbology),
      error,
    };
  });
}

interface ValidationIssueLike {
  message: string;
}

/** Minimal ZIP (store, no compression) builder producing a Uint8Array. */
export function zipSVGs(files: { name: string; content: string }[]): Uint8Array {
  const entries = files.map((f) => ({
    name: f.name,
    content: new TextEncoder().encode(f.content),
  }));
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;
  entries.forEach((e) => {
    const nameBytes = new TextEncoder().encode(e.name);
    const content = e.content;
    const header = new Uint8Array(30);
    const dv = new DataView(header.buffer);
    dv.setUint32(0, 0x04034b50, true); // local file header signature
    dv.setUint16(4, 20, true); // version needed
    dv.setUint16(6, 0, true); // flags
    dv.setUint16(8, 0, true); // compression (store)
    dv.setUint16(10, 0, true); // mod time
    dv.setUint16(12, 0, true); // mod date
    dv.setUint32(14, 0, true); // crc32 (placeholder)
    dv.setUint32(18, content.length, true); // compressed size
    dv.setUint32(22, content.length, true); // uncompressed size
    dv.setUint16(26, nameBytes.length, true); // name length
    dv.setUint16(28, 0, true); // extra length
    localChunks.push(header, nameBytes, content);

    const cd = new Uint8Array(46);
    const cdv = new DataView(cd.buffer);
    cdv.setUint32(0, 0x02014b50, true); // central dir signature
    cdv.setUint16(4, 20, true); // version made by
    cdv.setUint16(6, 20, true); // version needed
    cdv.setUint16(8, 0, true); // flags
    cdv.setUint16(10, 0, true); // compression
    cdv.setUint16(12, 0, true); // mod time
    cdv.setUint16(14, 0, true); // mod date
    cdv.setUint32(16, 0, true); // crc32
    cdv.setUint32(20, content.length, true); // compressed size
    cdv.setUint32(24, content.length, true); // uncompressed size
    cdv.setUint16(28, nameBytes.length, true); // name length
    cdv.setUint16(30, 0, true); // extra length
    cdv.setUint16(32, 0, true); // comment length
    cdv.setUint16(34, 0, true); // disk number
    cdv.setUint16(36, 0, true); // internal attrs
    cdv.setUint32(38, 0, true); // external attrs
    cdv.setUint32(42, offset, true); // local header offset
    centralChunks.push(cd, nameBytes);

    offset += header.length + nameBytes.length + content.length;
  });
  const centralSize = centralChunks.reduce((a, b) => a + b.length, 0);
  const end = new Uint8Array(22);
  const edv = new DataView(end.buffer);
  edv.setUint32(0, 0x06054b50, true); // end of central dir
  edv.setUint16(4, 0, true); // disk
  edv.setUint16(6, 0, true); // disk with central dir
  edv.setUint16(8, entries.length, true); // entries on disk
  edv.setUint16(10, entries.length, true); // total entries
  edv.setUint32(12, centralSize, true); // central dir size
  edv.setUint32(16, offset, true); // central dir offset
  edv.setUint16(20, 0, true); // comment length

  const all: Uint8Array[] = [...localChunks, ...centralChunks, end];
  const total = all.reduce((a, b) => a + b.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  all.forEach((p) => {
    out.set(p, pos);
    pos += p.length;
  });
  return out;
}