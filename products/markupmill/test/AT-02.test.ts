import { describe, it, expect } from 'vitest';
import { beautify } from '../src/engine/format';

// AT-02: `<pre>  keep\n  this  </pre>` → Beautify → `<pre>` content unchanged
describe('AT-02: beautify preserves pre content', () => {
  it('keeps pre content verbatim', () => {
    const input = '<pre>  keep\n  this  </pre>';
    const { output } = beautify(input, { indent: '2', lineWrap: false, maxLength: 80 });
    expect(output).toBe('<pre>\n  keep\n  this  \n</pre>\n');
  });
});