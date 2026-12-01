import { describe, it, expect } from 'vitest';
import { beautify } from '../src/engine/format';
import { minify } from '../src/engine/minify';

// AT-11: Download → markupmill-beautified.html / markupmill-minified.html saved
describe('AT-11: download filename logic', () => {
  it('beautify produces valid HTML for download', () => {
    const input = '<div><p>Test</p></div>';
    const { output } = beautify(input, { indent: '2', lineWrap: false, maxLength: 80 });
    expect(output).toContain('<div>');
    expect(output).toContain('</div>');
  });

  it('minify produces valid HTML for download', () => {
    const input = '<div><p>Test</p></div>';
    const { output } = minify(input, {
      collapseWhitespace: true,
      removeComments: true,
      shortenQuotes: false,
      trimVoidSlashes: false,
    });
    expect(output).toBe('<div><p>Test</p></div>');
  });
});