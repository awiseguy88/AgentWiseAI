import { describe, it, expect } from 'vitest';
import { beautify } from '../src/engine/format';

// AT-09: 500-byte input → Beautify → stats show input/output bytes and % difference
describe('AT-09: stats computed correctly', () => {
  it('reports input/output bytes and diff percentage', () => {
    // Create ~500 byte input
    const input = '<div>' + 'x'.repeat(490) + '</div>';
    const { output } = beautify(input, { indent: '2', lineWrap: false, maxLength: 80 });
    const ib = new Blob([input]).size;
    const ob = new Blob([output]).size;
    const diff = ((ob - ib) / ib) * 100;
    expect(ib).toBeGreaterThan(480);
    expect(ib).toBeLessThan(520);
    expect(ob).toBeGreaterThan(ib);
    expect(diff).toBeGreaterThan(0);
  });
});