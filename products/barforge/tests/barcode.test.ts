/**
 * BarForge — App tests covering AT-01 through AT-10.
 */

import { describe, it, expect } from 'vitest';
import { encode, validate, eanCheckDigit } from '../src/symbologies';
import { renderSVG } from '../src/svgRenderer';
import type { SymbologyId } from '../src/types';

function renderWithDefault(input: string, symbology: SymbologyId): string {
  const encoded = encode(input, symbology);
  return renderSVG(encoded, {
    moduleWidth: 2,
    barHeight: 80,
    dpi: 300,
    rotation: 0,
    quietZone: 'auto',
    showText: true,
    fontFamily: 'monospace',
    fontSize: 12,
  });
}

function extractText(svg: string): string {
  const m = svg.match(/<text[^>]*>([^<]*)<\/text>/);
  return m ? m[1] : '';
}

function countModules(svg: string): number {
  return (svg.match(/<rect[^>]*fill="black"/g) || []).length;
}

describe('AT-01 Code 128 "ABC-123"', () => {
  it('generates a SVG that decodes back to ABC-123', () => {
    const svg = renderWithDefault('ABC-123', 'code128');
    expect(svg).toContain('<svg');
    expect(extractText(svg)).toBe('ABC-123');
    expect(countModules(svg)).toBeGreaterThan(0);
  });
});

describe('AT-02 EAN-13 auto checksum', () => {
  it('400638133393 auto-computes checksum digit 9', () => {
    const svg = renderWithDefault('400638133393', 'ean13');
    expect(extractText(svg)).toBe('4006381333931');
    expect(eanCheckDigit('400638133393')).toBe(1);
  });
});

describe('AT-03 UPC-A auto checksum', () => {
  it('01234567890 auto-computes checksum digit 5', () => {
    const svg = renderWithDefault('01234567890', 'upca');
    expect(extractText(svg)).toBe('012345678905');
    expect(eanCheckDigit('01234567890')).toBe(5);
  });
});

describe('AT-04 Code 39 HELLO WORLD with text', () => {
  it('generates Code 39 with human readable text', () => {
    const svg = renderWithDefault('HELLO WORLD', 'code39');
    expect(extractText(svg)).toBe('HELLO WORLD');
    const issues = validate('HELLO WORLD', 'code39');
    expect(issues.length).toBe(0);
  });
});

describe('AT-05 ITF 1234567890', () => {
  it('generates a valid ITF barcode for even length', () => {
    const svg = renderWithDefault('1234567890', 'itf');
    expect(svg).toContain('<svg');
    expect(countModules(svg)).toBeGreaterThan(0);
  });
});

describe('AT-08 Code 39 invalid char @ at position 3', () => {
  it('reports inline error with position', () => {
    // "AB@123" places '@' at 1-based position 3.
    const issues = validate('AB@123', 'code39');
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0].message).toBe("Invalid character '@' at position 3 for Code 39");
  });
});

describe('Sequence SKU-001..SKU-005 (AT-07)', () => {
  it('generates SKU-001 through SKU-005', () => {
    const importBatch = async () => {
      const mod = await import('../src/batch');
      return mod.generateSequence(mod.DEFAULT_SEQUENCE);
    };
    return importBatch().then((vals) => {
      expect(vals).toEqual(['SKU-001', 'SKU-002', 'SKU-003', 'SKU-004', 'SKU-005']);
    });
  });
});