import { describe, it, expect } from 'vitest';
import { minify } from '../src/engine/minify';

// AT-08: `<input type="text" />` → Minify (shorten-quotes + trim-slashes) → `<input type=text>`
describe('AT-08: minify shortens quotes and trims void slashes', () => {
  it('unquotes simple attribute values and removes void slash', () => {
    const input = '<input type="text" />';
    const { output } = minify(input, {
      collapseWhitespace: true,
      removeComments: true,
      shortenQuotes: true,
      trimVoidSlashes: true,
    });
    expect(output).toBe('<input type=text>');
  });
});