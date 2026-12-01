import { describe, it, expect } from 'vitest';
import { minify } from '../src/engine/minify';

// AT-07: `<pre>  keep\n  this  </pre>` → Minify → `<pre>` content unchanged
describe('AT-07: minify preserves pre content', () => {
  it('keeps pre content verbatim when collapseWhitespace is true', () => {
    const input = '<pre>  keep\n  this  </pre>';
    const { output } = minify(input, {
      collapseWhitespace: true,
      removeComments: true,
      shortenQuotes: false,
      trimVoidSlashes: false,
    });
    expect(output).toBe('<pre>  keep\n  this  </pre>');
  });
});