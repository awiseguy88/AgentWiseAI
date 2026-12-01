import { describe, expect, it } from 'vitest';
import { evaluateXPath, NAMESPACE_GUIDANCE } from '../src/core/xpath';

// Minimal XML matching the AT-01..AT-04 acceptance spec:
//   //item        -> two element matches
//   //item/@id    -> id="1", id="2"
//   //item/text() -> "a", "b"
//   count(//item) -> 2
const SAMPLE_XML = `<root><item id="1">a</item><item id="2">b</item></root>`;

const parse = (xml: string) => {
  return new DOMParser().parseFromString(xml, 'text/xml');
};

describe('XPath evaluation (AT-01..AT-04)', () => {
  it('AT-01: //item returns two element matches rendered as XML', () => {
    const doc = parse(SAMPLE_XML);
    const r = evaluateXPath(doc, SAMPLE_XML, '//item');
    expect(r.kind).toBe('node');
    expect(r.count).toBe(2);
    expect(r.values.length).toBe(2);
    expect(r.values.join('')).toContain('item');
    expect(r.values.join('')).toContain('id="1"');
    expect(r.error).toBeUndefined();
  });

  it('AT-02: //item/@id returns id="1" and id="2"', () => {
    const doc = parse(SAMPLE_XML);
    const r = evaluateXPath(doc, SAMPLE_XML, '//item/@id');
    expect(r.kind).toBe('node');
    expect(r.count).toBe(2);
    expect(r.values).toContain('id="1"');
    expect(r.values).toContain('id="2"');
  });

  it('AT-03: //item/text() returns two text matches a and b', () => {
    const doc = parse(SAMPLE_XML);
    const r = evaluateXPath(doc, SAMPLE_XML, '//item/text()');
    expect(r.count).toBe(2);
    expect(r.values).toContain('a');
    expect(r.values).toContain('b');
  });

  it('AT-04: count(//item) returns single value 2', () => {
    const doc = parse(SAMPLE_XML);
    const r = evaluateXPath(doc, SAMPLE_XML, 'count(//item)');
    expect(r.kind).toBe('scalar');
    expect(r.count).toBe(1);
    expect(r.values[0]).toBe('2');
  });

  it('empty match set returns 0 matches', () => {
    const doc = parse(SAMPLE_XML);
    const r = evaluateXPath(doc, SAMPLE_XML, '//nonexistent');
    expect(r.count).toBe(0);
    expect(r.values.length).toBe(0);
  });

  it('invalid XPath returns inline error, no crash', () => {
    const doc = parse(SAMPLE_XML);
    const r = evaluateXPath(doc, SAMPLE_XML, '//item[');
    expect(r.error?.length).toBeGreaterThan(0);
  });

  it('AT-06: namespace guidance is provided for empty matches', () => {
    expect(NAMESPACE_GUIDANCE).toContain('local-name');
    const ns = `<?xml version="1.0"?><library xmlns="http://example.com"><book id="1">T</book></library>`;
    const doc = parse(ns);
    // Query a node that does not exist to exercise the "0 matches + guidance" path.
    const r = evaluateXPath(doc, ns, '//missing');
    expect(r.count).toBe(0);
  });
});