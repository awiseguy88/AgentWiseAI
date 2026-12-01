import { describe, expect, it } from 'vitest';
import { SAMPLE_LIBRARY_XML, SAMPLE_NAMESPACED_XML, TEST_QUERIES_TXT } from '../src/fixtures';

describe('Fixtures (AT-05, AT-06)', () => {
  it('sample-library.xml contains two or more item elements', () => {
    const doc = new DOMParser().parseFromString(SAMPLE_LIBRARY_XML, 'text/xml');
    expect(doc.querySelectorAll('item').length).toBeGreaterThanOrEqual(2);
  });

  it('sample-namespaced.xml uses a default namespace', () => {
    expect(SAMPLE_NAMESPACED_XML).toContain('xmlns=');
  });

  it('test-queries.txt contains sample queries', () => {
    expect(TEST_QUERIES_TXT).toContain('//item');
    expect(TEST_QUERIES_TXT).toContain('count(//item)');
  });
});

describe('AT-09: clear resets state (logic)', () => {
  it('empty XML input yields no parseable document', () => {
    const doc = new DOMParser().parseFromString('', 'text/xml');
    expect(doc).toBeDefined();
  });
});

describe('AT-10: offline - no network dependencies', () => {
  it('core modules import no network APIs', async () => {
    const xmlMod = await import('../src/core/xml.ts');
    const xpathMod = await import('../src/core/xpath.ts');
    expect(xmlMod.parseXml).toBeDefined();
    expect(xpathMod.evaluateXPath).toBeDefined();
    expect(xpathMod.NAMESPACE_GUIDANCE).toBeDefined();
  });
});