import { describe, expect, it } from 'vitest';
import { parseXml, serializeXml, namespaceGuidanceHint } from '../src/core/xml';

describe('XML parsing (AT-01 setup)', () => {
  it('parses a valid XML document', () => {
    const r = parseXml('<library><item id="1"><title>A</title></item></library>');
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.doc!.documentElement.nodeName).toBe('library');
    }
  });

  it('rejects empty XML input', () => {
    const r = parseXml('');
    expect(r.ok).toBe(false);
    expect(r.error?.length).toBeGreaterThan(0);
  });

  it('reports malformed XML inline, no crash', () => {
    const r = parseXml('<library><item>unclosed</library>');
    expect(r.ok).toBe(false);
    expect(r.error?.length).toBeGreaterThan(0);
  });

  it('serializes an element as XML', () => {
    const r = parseXml('<library><item id="1"><title>A</title></item></library>');
    if (r.ok) {
      const item = r.doc!.querySelector('item')!;
      const s = serializeXml(item, false);
      expect(s).toContain('item');
      expect(s).toContain('id="1"');
    }
  });

  it('pretty-print produces indented XML', () => {
    const r = parseXml('<library><item id="1"><title>A</title></item></library>');
    if (r.ok) {
      const s = serializeXml(r.doc!.documentElement, true);
      expect(s).toContain('\n');
    }
  });

  it('namespace guidance hint mentions local-name', () => {
    const h = namespaceGuidanceHint();
    expect(h.toLowerCase()).toContain('local-name');
  });
});
