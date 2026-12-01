import { describe, it, expect } from 'vitest';
import { beautify } from '../src/engine/format';

// AT-04: `<span>a</span><span>b</span>` → Beautify → inline spans on same line
describe('AT-04: beautify keeps inline elements on same line', () => {
  it('does not add newlines between inline elements', () => {
    const input = '<span>a</span><span>b</span>';
    const { output } = beautify(input, { indent: '2', lineWrap: false, maxLength: 80 });
    expect(output).toBe('<span>a</span><span>b</span>\n');
  });
});