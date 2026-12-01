import { describe, it, expect } from 'vitest';
import { minify } from '../src/engine/minify';

// AT-05: `<div>  <p>Hello</p>  </div>` → Minify → `<div><p>Hello</p></div>`
describe('AT-05: minify collapses whitespace outside raw elements', () => {
  it('removes extra whitespace between block elements', () => {
    const input = '<div>  <p>Hello</p>  </div>';
    const { output } = minify(input, {
      collapseWhitespace: true,
      removeComments: true,
      shortenQuotes: false,
      trimVoidSlashes: false,
    });
    expect(output).toBe('<div><p>Hello</p></div>');
  });
});