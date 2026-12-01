import { describe, it, expect } from 'vitest';
import { minify } from '../src/engine/minify';

// AT-06: `<!-- comment --><div>x</div>` → Minify (remove-comments) → `<div>x</div>`
describe('AT-06: minify removes comments', () => {
  it('strips HTML comments when removeComments is true', () => {
    const input = '<!-- comment --><div>x</div>';
    const { output } = minify(input, {
      collapseWhitespace: true,
      removeComments: true,
      shortenQuotes: false,
      trimVoidSlashes: false,
    });
    expect(output).toBe('<div>x</div>');
  });
});